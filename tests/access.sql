-- Local Supabase only. Exercise RLS under client roles, then roll back every fixture.
begin;
insert into storage.buckets (id, name) values
  ('portfolio-photos','portfolio-photos'), ('portfolio-photos-dev','portfolio-photos-dev')
  on conflict (id) do nothing;
select set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
insert into auth.users(id) values (auth.uid());

create function pg_temp.check_denied() returns void language plpgsql as $$
declare
  bucket text;
begin
  perform 1 from public.photos;
  begin
    insert into public.portfolio_admins(user_id) values(auth.uid());
    raise exception 'Unexpected admin enrollment';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.photos(title, category, file_path, url) values ('test', '', 'photos/test.png', 'test');
    raise exception 'Unexpected photo insert';
  exception when insufficient_privilege then null;
  end;
  foreach bucket in array array['portfolio-photos', 'portfolio-photos-dev'] loop
    begin
      insert into storage.objects (bucket_id, name) values (bucket, 'photos/' || gen_random_uuid() || '.png');
      raise exception 'Unexpected storage write in %', bucket;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;

set local role anon;
select pg_temp.check_denied();
set local role authenticated;
select pg_temp.check_denied();
reset role;
insert into public.portfolio_admins(user_id) values(auth.uid());
set local role authenticated;
insert into public.photos(title, category, file_path, url)
  values ('test', '', 'photos/test.png', auth.uid()::text);
insert into storage.objects (bucket_id, name)
  select id, 'photos/' || auth.uid() || '.png' from (values ('portfolio-photos'),('portfolio-photos-dev')) b(id);
do $$
begin
  if (select count(*) from storage.objects where name = 'photos/' || auth.uid() || '.png') <> 2 then
    raise exception 'Admin storage access failed';
  end if;
  begin
    update storage.objects set name = 'invalid.txt'
      where name = 'photos/' || auth.uid() || '.png';
    raise exception 'Unexpected non-image rename';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.portfolio_admins where user_id = auth.uid();
set local role authenticated;
select pg_temp.check_denied();
do $$
begin
  update public.photos set title = 'changed' where url = auth.uid()::text;
  if found then raise exception 'Unexpected edit after revocation'; end if;
  delete from public.photos where url = auth.uid()::text;
  if found then raise exception 'Unexpected deletion after revocation'; end if;
  update storage.objects set name = 'photos/renamed.png'
    where name = 'photos/' || auth.uid() || '.png';
  if found then raise exception 'Unexpected storage edit after revocation'; end if;
end $$;
rollback;
