-- Run as database owner. See README for bucket creation and admin enrollment.
begin;

create table if not exists public.photos (
  id bigserial primary key,
  created_at timestamptz default now(),
  title text not null,
  category text not null,
  file_path text not null,
  url text not null,
  original_name text
);

-- Preserve the existing primary key type on installations using UUIDs.
alter table public.photos
  add column if not exists labels text[],
  add column if not exists camera text,
  add column if not exists lens text,
  add column if not exists aperture text,
  add column if not exists shutter_speed text,
  add column if not exists iso integer,
  add column if not exists focal_length text,
  add column if not exists captured_at timestamptz,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

create table if not exists public.portfolio_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.portfolio_admins enable row level security;
revoke all on public.portfolio_admins from public, anon, authenticated;
grant select on public.portfolio_admins to authenticated;
drop policy if exists portfolio_self on public.portfolio_admins;
create policy portfolio_self on public.portfolio_admins for select to authenticated
  using (user_id = (select auth.uid()));

alter table public.photos enable row level security;
revoke all on public.photos from public, anon, authenticated;
grant select on public.photos to anon, authenticated;
grant insert, update, delete on public.photos to authenticated;
do $$
declare
  seq regclass := pg_get_serial_sequence('public.photos', 'id');
begin
  if seq is not null then
    execute format('grant usage on sequence %s to authenticated', seq);
  end if;
end $$;

drop policy if exists "Authenticated insert access" on public.photos;
drop policy if exists "Public read access" on public.photos;
create policy "Public read access" on public.photos for select to anon, authenticated using (true);

-- Restrictive policies also constrain existing permissive policies. Keep unrelated
-- buckets under their own policies. UPDATE checks both old and new bucket IDs.
do $$
declare
  admin_check constant text := 'exists (select 1 from public.portfolio_admins where user_id = (select auth.uid()))';
  target_bucket constant text := 'bucket_id in (''portfolio-photos'', ''portfolio-photos-dev'')';
  operation text;
  guard text;
begin
  execute 'drop policy if exists portfolio_admin on public.photos';
  execute format('create policy portfolio_admin on public.photos for all to authenticated using (%s) with check (%s)', admin_check, admin_check);
  execute 'drop policy if exists portfolio_admin on storage.objects';
  execute format('create policy portfolio_admin on storage.objects for all to authenticated using (%1$s and %2$s) with check (%1$s and %2$s)', target_bucket, admin_check);

  foreach operation in array array['insert','update','delete'] loop
    guard := case operation when 'insert' then 'with check (%1$s)'
                            when 'update' then 'using (%1$s) with check (%1$s)'
                            else 'using (%1$s)' end;
    execute format('drop policy if exists portfolio_%s on public.photos', operation);
    execute format('create policy portfolio_%s on public.photos as restrictive for %s to authenticated ', operation, operation)
      || format(guard, admin_check);
    execute format('drop policy if exists portfolio_%s on storage.objects', operation);
    execute format('create policy portfolio_%s on storage.objects as restrictive for %s to authenticated ', operation, operation)
      || format(guard, 'not (' || target_bucket || ') or ' || admin_check);
    execute format('drop policy if exists portfolio_anon_%s on storage.objects', operation);
    execute format('create policy portfolio_anon_%s on storage.objects as restrictive for %s to anon ', operation, operation)
      || format(guard, 'not (' || target_bucket || ')');
  end loop;
end $$;
-- Preserve stricter bucket settings. Apply only to existing portfolio buckets.
update storage.buckets b
set file_size_limit = least(b.file_size_limit, 10485760),
    allowed_mime_types = array(
      select mime from unnest(array['image/jpeg','image/png','image/webp','image/gif']) mime
      where b.allowed_mime_types is null or mime = any(b.allowed_mime_types)
        or 'image/*' = any(b.allowed_mime_types)
    )
where b.id in ('portfolio-photos', 'portfolio-photos-dev');

drop policy if exists portfolio_image_path on storage.objects;
create policy portfolio_image_path on storage.objects as restrictive for insert to authenticated
  with check (bucket_id not in ('portfolio-photos','portfolio-photos-dev')
    or name ~* '^photos/[a-z0-9_-]+[.](jpe?g|png|webp|gif)$');
drop policy if exists portfolio_image_rename on storage.objects;
create policy portfolio_image_rename on storage.objects as restrictive for update to authenticated
  with check (bucket_id not in ('portfolio-photos','portfolio-photos-dev')
    or name ~* '^photos/[a-z0-9_-]+[.](jpe?g|png|webp|gif)$');
notify pgrst, 'reload schema';
commit;
