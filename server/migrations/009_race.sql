begin;

create table if not exists public.campfire_race (
  id smallint primary key check (id = 1),
  state jsonb not null default '{"room":null,"records":[]}'::jsonb,
  revision bigint not null default 0
);

alter table public.campfire_race enable row level security;
revoke all on table public.campfire_race from public, anon, authenticated;
grant select, update on table public.campfire_race to service_role;
insert into public.campfire_race (id) values (1) on conflict (id) do nothing;

commit;

notify pgrst, 'reload schema';
