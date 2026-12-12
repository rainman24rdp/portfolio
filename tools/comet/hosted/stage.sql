-- Explicitly staged on Portfolio - Dev. Excluded from normal portfolio setup.
begin;
create schema parm_stage;
revoke all on schema parm_stage from public, anon, authenticated;
grant usage on schema parm_stage to authenticated;
create table parm_stage.clients (
  client_id uuid primary key,
  owner_id uuid not null references public.portfolio_admins(user_id) on delete cascade,
  expires_at timestamptz not null
);
create table parm_stage.receipts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.portfolio_admins(user_id) on delete cascade,
  event_id uuid not null,
  body text not null default 'synthetic comet note' check (body = 'synthetic comet note'),
  created_at timestamptz not null default now(),
  unique(owner_id,event_id)
);
alter table parm_stage.clients enable row level security;
alter table parm_stage.receipts enable row level security;
revoke all on parm_stage.clients, parm_stage.receipts from public, anon, authenticated;
-- Existing gallery and storage write policies depend on visibility of this row.
create policy direct_admin_sessions on public.portfolio_admins as restrictive
  for select to authenticated using ((select auth.jwt()->>'client_id') is null);

-- Only the explicitly paired client receives this audience. Enabling the hook
-- in Dev Auth is a separate step. Ordinary login claims are returned unchanged.
create function public.parm_stage_claims(event jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  if exists(select 1 from parm_stage.clients c
      where c.client_id::text = coalesce(event->>'client_id',event->'claims'->>'client_id')
      and c.owner_id::text = event->>'user_id' and c.expires_at > now()) then
    return jsonb_set(event, '{claims,aud}', to_jsonb('https://ctfonzhhkxsvrgrnrjpp.supabase.co/functions/v1/parm-comet/mcp'::text));
  end if;
  return event;
end $$;
revoke all on function public.parm_stage_claims(jsonb) from public, anon, authenticated;
grant execute on function public.parm_stage_claims(jsonb) to supabase_auth_admin;
grant usage on schema parm_stage to supabase_auth_admin;
grant select on parm_stage.clients to supabase_auth_admin;
create policy auth_hook on parm_stage.clients for select to supabase_auth_admin using (true);

-- Bounded operation in an unexposed schema. Owner and OAuth client come from
-- the verified request. Callers cannot set note content, owner, ID or time.
create function parm_stage.save_comet(p_event uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  receipt uuid;
  is_new boolean;
begin
  if actor is null or p_event is null or
    (auth.jwt()->>'aud') is distinct from 'https://ctfonzhhkxsvrgrnrjpp.supabase.co/functions/v1/parm-comet/mcp' or
    not exists(select 1 from parm_stage.clients c
      join auth.oauth_clients a on a.id=c.client_id and a.deleted_at is null
      where c.owner_id = actor and c.client_id::text = (auth.jwt()->>'client_id')
        and c.expires_at > now()) then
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
revoke all on function parm_stage.save_comet(uuid) from public,anon,authenticated;
grant execute on function parm_stage.save_comet(uuid) to authenticated;
create function public.parm_save_comet(p_event uuid) returns jsonb
language sql security invoker set search_path = '' as $$
  select parm_stage.save_comet(p_event);
$$;
revoke all on function public.parm_save_comet(uuid) from public,anon,authenticated;
grant execute on function public.parm_save_comet(uuid) to authenticated;

grant select on parm_stage.receipts, parm_stage.clients to authenticated;
create policy receipt_owner on parm_stage.receipts for select to authenticated using (
  (select auth.jwt()->>'client_id') is null and owner_id=(select auth.uid())
);
create policy client_owner on parm_stage.clients for select to authenticated using (
  (select auth.jwt()->>'client_id') is null and owner_id=(select auth.uid())
);
create function public.parm_comet_status() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'clients',coalesce((select jsonb_agg(client_id) from parm_stage.clients where expires_at > now()),'[]'::jsonb),
    'receipts',coalesce((select jsonb_agg(r order by r.created_at desc) from (
      select id,event_id,body,created_at from parm_stage.receipts order by created_at desc limit 10
    ) r),'[]'::jsonb)
  );
$$;
revoke all on function public.parm_comet_status() from public,anon,authenticated;
grant execute on function public.parm_comet_status() to authenticated;
notify pgrst, 'reload schema';
commit;
