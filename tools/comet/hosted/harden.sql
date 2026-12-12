-- Dev-only follow-up to stage.sql. Apply before enrolling the first client.
begin;
alter table parm_stage.clients
  add column event_id uuid not null unique default gen_random_uuid(),
  add column enrolled_at timestamptz not null default now(),
  add constraint short_enrollment check (expires_at > enrolled_at and expires_at <= enrolled_at + interval '1 hour');

-- Hide the tables from GraphQL discovery. Only narrow RPCs return data.
revoke select on parm_stage.receipts, parm_stage.clients from authenticated;
create function parm_stage.status() returns jsonb
language sql stable security definer set search_path = '' as $$
  with owner as (
    select s.user_id from auth.sessions s
    join public.portfolio_admins a on a.user_id=s.user_id
    where s.id::text = auth.jwt()->>'session_id' and s.user_id=auth.uid()
      and s.oauth_client_id is null and auth.jwt()->>'client_id' is null
      and (s.not_after is null or s.not_after > now())
  )
  select jsonb_build_object(
    'clients',coalesce((select jsonb_agg(client_id) from parm_stage.clients
      where owner_id in (select user_id from owner) and expires_at > now()),'[]'::jsonb),
    'receipts',coalesce((select jsonb_agg(r order by r.created_at desc) from (
      select id,event_id,body,created_at from parm_stage.receipts
      where owner_id in (select user_id from owner) order by created_at desc limit 10
    ) r),'[]'::jsonb)
  );
$$;
revoke all on function parm_stage.status() from public,anon,authenticated;
grant execute on function parm_stage.status() to authenticated;
create or replace function public.parm_comet_status() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select parm_stage.status();
$$;

-- Inspect the server-side request before the UI offers a consent button.
-- No caller-supplied callback, scope, or client name is trusted.
create function parm_stage.review_request(p_request text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('client',c.client_id,'callback',r.redirect_uri,
    'scope',r.scope,'event',c.event_id,'expires',c.expires_at)
  from auth.oauth_authorizations r
  join parm_stage.clients c on c.client_id=r.client_id
  join auth.oauth_clients a on a.id=c.client_id
  join auth.sessions s on s.user_id=c.owner_id
  where r.authorization_id=p_request and r.status='pending' and r.expires_at>now()
    and c.expires_at>now() and c.owner_id=auth.uid()
    and (r.user_id is null or r.user_id=c.owner_id)
    and s.id::text=auth.jwt()->>'session_id' and s.oauth_client_id is null
    and (s.not_after is null or s.not_after>now()) and auth.jwt()->>'client_id' is null
    and a.deleted_at is null and a.registration_type='manual'
    and r.resource='https://ctfonzhhkxsvrgrnrjpp.supabase.co/functions/v1/parm-comet/mcp'
    and r.code_challenge_method='s256' and r.code_challenge is not null
    and r.redirect_uri=a.redirect_uris
    and r.redirect_uri ~ '^https://chatgpt[.]com/(connector_platform_oauth_redirect|connector/oauth/[a-zA-Z0-9_-]+)$'
    and string_to_array(r.scope,' ') <@ array['openid','email','profile']
    and 'openid'=any(string_to_array(r.scope,' '));
$$;
revoke all on function parm_stage.review_request(text) from public,anon,authenticated;
grant execute on function parm_stage.review_request(text) to authenticated;
create function public.parm_comet_review(p_request text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select parm_stage.review_request(p_request);
$$;
revoke all on function public.parm_comet_review(text) from public,anon,authenticated;
grant execute on function public.parm_comet_review(text) to authenticated;

create or replace function parm_stage.save_comet(p_event uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  receipt uuid;
  is_new boolean;
begin
  if actor is null or p_event is null or
    (auth.jwt()->>'aud') is distinct from 'https://ctfonzhhkxsvrgrnrjpp.supabase.co/functions/v1/parm-comet/mcp' or
    not exists(select 1 from parm_stage.clients c
      join auth.oauth_clients a on a.id=c.client_id and a.deleted_at is null and a.registration_type='manual'
      join auth.sessions s on s.oauth_client_id=c.client_id and s.user_id=c.owner_id
      join auth.oauth_consents g on g.client_id=c.client_id and g.user_id=c.owner_id
      where c.owner_id=actor and c.client_id::text=auth.jwt()->>'client_id'
        and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
        and s.created_at >= c.enrolled_at
        and g.revoked_at is null and g.granted_at >= c.enrolled_at
        and c.event_id=p_event and c.expires_at>now()) then
    raise insufficient_privilege;
  end if;
  insert into parm_stage.receipts(owner_id,event_id) values (actor,p_event)
    on conflict (owner_id,event_id) do nothing returning id into receipt;
  is_new := found;
  if not is_new then
    select id into strict receipt from parm_stage.receipts where owner_id=actor and event_id=p_event;
  end if;
  return jsonb_build_object('id',receipt,'event_id',p_event,'replay',not is_new);
end $$;
notify pgrst, 'reload schema';
commit;
