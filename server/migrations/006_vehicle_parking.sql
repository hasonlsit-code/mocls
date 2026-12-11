begin;

alter table public.campfire_ride_leases add column if not exists parked_pose jsonb;
alter table public.campfire_ride_leases drop constraint if exists campfire_ride_leases_id_check;
alter table public.campfire_ride_leases add constraint campfire_ride_leases_id_check
  check (id in ('car', 'swing', 'bike-1', 'bike-2', 'bike-3', 'bike-4', 'bike-5', 'bike-6', 'bike-7'));

insert into public.campfire_ride_leases (id)
select 'bike-' || number from generate_series(1, 7) as number
on conflict (id) do nothing;

commit;

notify pgrst, 'reload schema';
