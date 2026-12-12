-- Run in the same transaction as stage.sql and harden.sql on a disposable local stack only.
-- This client is fictional. No OAuth tokens are issued.
insert into auth.oauth_clients(id,registration_type,redirect_uris,grant_types,token_endpoint_auth_method)
values ('00000000-0000-4000-8000-000000000001','manual','https://chatgpt.com/connector_platform_oauth_redirect','authorization_code','none');
insert into parm_stage.clients(client_id,owner_id,expires_at)
select '00000000-0000-4000-8000-000000000001', user_id, now() + interval '5 minutes'
from public.portfolio_admins limit 1;
insert into auth.sessions(id,user_id,oauth_client_id,created_at)
select gen_random_uuid(),owner_id,client_id,now() from parm_stage.clients
union all select gen_random_uuid(),owner_id,null,now() from parm_stage.clients;
insert into auth.oauth_consents(id,user_id,client_id,scopes,granted_at)
select gen_random_uuid(),owner_id,client_id,'openid',now() from parm_stage.clients;
insert into auth.oauth_authorizations(id,authorization_id,client_id,redirect_uri,scope,resource,code_challenge_method,code_challenge)
select gen_random_uuid(),'fixture',client_id,'https://chatgpt.com/connector_platform_oauth_redirect','openid',
  'https://ctfonzhhkxsvrgrnrjpp.supabase.co/functions/v1/parm-comet/mcp','s256',repeat('a',43) from parm_stage.clients;
do $$
begin
  perform set_config('probe.event',(select event_id::text from parm_stage.clients),true);
  perform set_config('probe.session',(select id::text from auth.sessions where oauth_client_id in (select client_id from parm_stage.clients)),true);
  perform set_config('probe.direct',(select id::text from auth.sessions where user_id in (select owner_id from parm_stage.clients) and oauth_client_id is null order by created_at desc limit 1),true);
  perform set_config('probe.owner',(select owner_id::text from parm_stage.clients),true);
end $$;
set local role supabase_auth_admin;
do $$
declare
  payload jsonb := jsonb_build_object('user_id',current_setting('probe.owner'),'claims',
    jsonb_build_object('sub',current_setting('probe.owner'),'session_id',current_setting('probe.session'),'aud','authenticated','role','authenticated'));
  result jsonb;
begin
  if public.parm_stage_claims(payload) <> payload then raise exception 'direct login changed'; end if;
  result := public.parm_stage_claims(jsonb_set(payload,'{claims,client_id}','"00000000-0000-4000-8000-000000000001"'));
  perform set_config('request.jwt.claims',(result->'claims')::text,true);
end $$;
set local role authenticated;
do $$
declare
  event uuid := current_setting('probe.event')::uuid;
  saved jsonb;
  replay jsonb;
  claims jsonb := auth.jwt();
begin
  if exists(select 1 from public.portfolio_admins) then raise exception 'delegated admin'; end if;
  if has_table_privilege('authenticated','parm_stage.receipts','select') or has_table_privilege('authenticated','parm_stage.clients','select') then
    raise exception 'unexpected table grant'; end if;
  begin
    perform public.parm_save_comet(gen_random_uuid());
    raise exception 'unassigned event accepted';
  exception when insufficient_privilege then null; end;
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
  perform set_config('request.jwt.claims',jsonb_set(claims-'client_id','{session_id}',to_jsonb(current_setting('probe.direct')))::text,true);
  if not exists(select 1 from public.portfolio_admins) then raise exception 'admin guard broken'; end if;
  if jsonb_array_length(public.parm_comet_status()->'receipts') <> 1 then raise exception 'missing receipt'; end if;
  if public.parm_comet_review('fixture')->>'event' is distinct from event::text then raise exception 'review failed'; end if;
  perform set_config('probe.delegated',claims::text,true);
end $$;
reset role;
update auth.oauth_authorizations set code_challenge_method='plain' where authorization_id='fixture';
set local role authenticated;
do $$begin
  if public.parm_comet_review('fixture') is not null then raise exception 'plain PKCE accepted'; end if;
  perform set_config('request.jwt.claims',current_setting('probe.delegated'),true);
end $$;
reset role;
update auth.oauth_consents set revoked_at=now() where client_id in (select client_id from parm_stage.clients);
set local role authenticated;
do $$begin
  begin
    perform public.parm_save_comet(current_setting('probe.event')::uuid);
    raise exception 'revocation ignored';
  exception when insufficient_privilege then null; end;
  raise notice 'Hook, review, replay, event restrictions, audience, admin isolation, receipts and revocation passed';
end $$;
reset role;
update auth.oauth_consents set revoked_at=null where client_id in (select client_id from parm_stage.clients);
update parm_stage.clients set enrolled_at=now()-interval '2 minutes',expires_at=now()-interval '1 minute';
set local role authenticated;
do $$begin
  begin
    perform public.parm_save_comet(current_setting('probe.event')::uuid);
    raise exception 'expired grant accepted';
  exception when insufficient_privilege then null; end;
  raise notice 'Plain PKCE and expired grant denied';
end $$;
rollback;
