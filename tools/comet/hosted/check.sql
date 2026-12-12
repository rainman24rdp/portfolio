-- Run in the same transaction as stage.sql on a disposable local stack only.
-- This client is fictional. No OAuth tokens are issued.
insert into auth.oauth_clients(id,registration_type,redirect_uris,grant_types,token_endpoint_auth_method)
values ('00000000-0000-4000-8000-000000000001','manual','https://example.invalid/return','authorization_code','none');
insert into parm_stage.clients(client_id,owner_id,expires_at)
select '00000000-0000-4000-8000-000000000001', user_id, now() + interval '5 minutes'
from public.portfolio_admins limit 1;
do $$
begin
  perform set_config('probe.owner',(select owner_id::text from parm_stage.clients),true);
end $$;
set local role supabase_auth_admin;
do $$
declare
  payload jsonb := jsonb_build_object('user_id',current_setting('probe.owner'),'claims',
    jsonb_build_object('sub',current_setting('probe.owner'),'aud','authenticated','role','authenticated'));
  result jsonb;
begin
  if public.parm_stage_claims(payload) <> payload then raise exception 'direct login changed'; end if;
  result := public.parm_stage_claims(jsonb_set(payload,'{claims,client_id}','"00000000-0000-4000-8000-000000000001"'));
  perform set_config('request.jwt.claims',(result->'claims')::text,true);
end $$;
set local role authenticated;
do $$
declare
  event uuid := gen_random_uuid();
  saved jsonb;
  replay jsonb;
  claims jsonb := auth.jwt();
begin
  if exists(select 1 from public.portfolio_admins) then raise exception 'delegated admin'; end if;
  saved := public.parm_save_comet(event);
  replay := public.parm_save_comet(event);
  if saved->>'id' is distinct from replay->>'id' or saved->>'replay' <> 'false' or replay->>'replay' <> 'true'
    then raise exception 'replay mismatch'; end if;
  if public.parm_comet_status()->'receipts' <> '[]'::jsonb then raise exception 'delegated read'; end if;
  perform set_config('request.jwt.claims',jsonb_set(claims,'{aud}','"authenticated"')::text,true);
  begin
    perform public.parm_save_comet(event);
    raise exception 'wrong audience accepted';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',(claims-'client_id')::text,true);
  if not exists(select 1 from public.portfolio_admins) then raise exception 'admin guard broken'; end if;
  if jsonb_array_length(public.parm_comet_status()->'receipts') <> 1 then raise exception 'missing receipt'; end if;
  raise notice 'Hook, replay, audience, admin isolation and receipt passed';
end $$;
rollback;
