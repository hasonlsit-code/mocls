begin;

create table if not exists public.campfire_garage (
  id smallint primary key check (id = 1),
  is_open boolean not null default false,
  revision bigint not null default 0,
  reset_id uuid
);

alter table public.campfire_garage enable row level security;
revoke all on public.campfire_garage from public, anon, authenticated;
grant select, update on public.campfire_garage to service_role;

-- Changes the default parking layout once, while leaving current drivers in their cars.
with installed as (
  insert into public.campfire_garage (id) values (1) on conflict do nothing returning id
)
update public.campfire_ride_leases
set parked_pose = null
where id in ('car', 'porsche', 'rangerover', 'mercedes', 'audi', 'vf9', 'lambo')
  and (expires_at is null or expires_at <= now())
  and exists (select 1 from installed);

create or replace function public.campfire_garage_change(p_open boolean, p_reset boolean)
returns public.campfire_garage
language plpgsql
set search_path = ''
as $$
declare updated public.campfire_garage;
begin
  update public.campfire_garage
  set is_open = p_reset or p_open,
      revision = revision + 1,
      reset_id = case when p_reset then gen_random_uuid() else reset_id end
  where id = 1 returning * into strict updated;

  if p_reset then
    update public.campfire_ride_leases
    set parked_pose = null, member_id = null, lease_id = null, expires_at = null
    where id in ('car', 'porsche', 'rangerover', 'mercedes', 'audi', 'vf9', 'lambo');

    update public.campfire_race
    set state = jsonb_set(state, '{room}', 'null'::jsonb), revision = revision + 1
    where id = 1;
  end if;
  return updated;
end;
$$;

revoke all on function public.campfire_garage_change(boolean, boolean) from public, anon, authenticated;
grant execute on function public.campfire_garage_change(boolean, boolean) to service_role;
commit;

notify pgrst, 'reload schema';
