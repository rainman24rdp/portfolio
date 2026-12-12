-- Read-only. Substitute the target project's VITE_SUPABASE_URL (no trailing slash)
-- and VITE_STORAGE_BUCKET. Run as database owner before and after rollout.
with target as (
  select 'https://<project-ref>.supabase.co'::text as origin,
         'portfolio-photos'::text as bucket
), gallery as (
  select count(*) as photo_rows,
         count(*) filter (where o.id is null) as missing_objects,
         count(*) filter (where p.url is distinct from
           t.origin || '/storage/v1/object/public/' || t.bucket || '/' || p.file_path
         ) as url_review,
         count(*) filter (where p.latitude is not null or p.longitude is not null) as rows_with_coordinates
  from public.photos p cross join target t
  left join storage.objects o on o.bucket_id = t.bucket and o.name = p.file_path
)
select g.*, b.id as bucket, b.public as public_bucket,
       b.file_size_limit, b.allowed_mime_types,
       to_regclass('public.portfolio_admins') is not null as admin_table,
       (select count(*) from pg_policies
        where (schemaname, tablename) in (('public','photos'), ('storage','objects'))
          and permissive = 'RESTRICTIVE' and policyname like 'portfolio\_%') as write_guards,
       has_table_privilege('anon', 'public.photos', 'select') as guest_select,
       has_table_privilege('anon', 'public.photos', 'insert,update,delete') as guest_write_grant
from target t cross join gallery g
left join storage.buckets b on b.id = t.bucket;
