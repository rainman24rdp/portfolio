-- Local integration fixture only. Do not include in portfolio migrations.
begin;
create table public.memory_probe_actors (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.memory_probe_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.memory_probe_actors(user_id) on delete cascade,
  event_id uuid not null,
  body text not null check (body = 'synthetic comet note'),
  created_at timestamptz not null default now(),
  unique (owner_id, event_id)
);
alter table public.memory_probe_actors enable row level security;
alter table public.memory_probe_events enable row level security;
revoke all on public.memory_probe_actors, public.memory_probe_events from public, anon, authenticated;
grant select on public.memory_probe_actors, public.memory_probe_events to authenticated;
grant insert(event_id, body) on public.memory_probe_events to authenticated;
create policy probe_self on public.memory_probe_actors for select to authenticated
  using (user_id = (select auth.uid()));
create policy probe_read on public.memory_probe_events for select to authenticated
  using (owner_id = (select auth.uid()) and exists (select 1 from public.memory_probe_actors));
create policy probe_create on public.memory_probe_events for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.memory_probe_actors));
notify pgrst, 'reload schema';
commit;
