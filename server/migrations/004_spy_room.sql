begin;

create table if not exists public.campfire_spy_room (
  id smallint primary key check (id = 1),
  state jsonb,
  revision bigint not null default 0
);

alter table public.campfire_spy_room enable row level security;
revoke all on table public.campfire_spy_room from public, anon, authenticated;
grant select, update on table public.campfire_spy_room to service_role;

insert into public.campfire_spy_room (id) values (1) on conflict (id) do nothing;

commit;

notify pgrst, 'reload schema';
