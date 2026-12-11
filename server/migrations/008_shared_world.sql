-- One time of day and weather shared by everyone. Safe to run again.
begin;

create table if not exists public.campfire_world (
  id text primary key default 'main' check (id = 'main'),
  time_of_day text not null default 'night' check (time_of_day in ('morning', 'noon', 'sunset', 'night')),
  weather text not null default 'clear' check (weather in ('clear', 'drizzle', 'storm', 'snow', 'autumn')),
  changed_by uuid references public.members(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.campfire_world enable row level security;
revoke all on table public.campfire_world from public, anon, authenticated;
grant select, insert, update on table public.campfire_world to service_role;
insert into public.campfire_world (id) values ('main') on conflict (id) do nothing;

commit;

notify pgrst, 'reload schema';
