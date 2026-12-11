begin;

create table if not exists public.campfire_ride_leases (
  id text primary key check (id in ('car', 'swing')),
  member_id uuid,
  lease_id uuid,
  expires_at timestamptz,
  check ((member_id is null and lease_id is null and expires_at is null)
      or (member_id is not null and lease_id is not null and expires_at is not null))
);

alter table public.campfire_ride_leases enable row level security;
revoke all on table public.campfire_ride_leases from public, anon, authenticated;
grant select, update on table public.campfire_ride_leases to service_role;
insert into public.campfire_ride_leases (id) values ('car'), ('swing') on conflict (id) do nothing;

commit;

notify pgrst, 'reload schema';
