-- Six more cars in the new car park. Safe to run again: every statement is idempotent.
begin;

alter table public.campfire_ride_leases add column if not exists parked_pose jsonb;
alter table public.campfire_ride_leases drop constraint if exists campfire_ride_leases_id_check;
alter table public.campfire_ride_leases add constraint campfire_ride_leases_id_check
  check (id in ('car', 'swing', 'bike-1', 'bike-2', 'bike-3', 'bike-4', 'bike-5', 'bike-6', 'bike-7',
    'porsche', 'rangerover', 'mercedes', 'audi', 'vf9', 'lambo'));

insert into public.campfire_ride_leases (id)
values ('porsche'), ('rangerover'), ('mercedes'), ('audi'), ('vf9'), ('lambo')
on conflict (id) do nothing;

-- The roadster's timber garage is gone; a roadster still parked there returns to its bay in the car park.
update public.campfire_ride_leases set parked_pose = null
where id = 'car' and member_id is null and parked_pose is not null
  and (parked_pose->>'x')::float8 between 3.5 and 9.5
  and (parked_pose->>'z')::float8 between 10.5 and 16.8;

commit;

notify pgrst, 'reload schema';
