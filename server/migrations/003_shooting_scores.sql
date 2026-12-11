create table if not exists public.campfire_shooting_scores (
  member_id uuid primary key references public.members(id) on delete cascade,
  best_score integer not null default 0 check (best_score >= 0),
  best_at timestamptz,
  challenge_id uuid,
  challenge_seed bigint,
  started_at timestamptz,
  last_round uuid,
  last_score integer check (last_score >= 0),
  last_improved boolean,
  check ((challenge_id is null and challenge_seed is null and started_at is null)
    or (challenge_id is not null and challenge_seed is not null and started_at is not null))
);

alter table public.campfire_shooting_scores enable row level security;
revoke all on public.campfire_shooting_scores from anon, authenticated;
grant select, insert, update on public.campfire_shooting_scores to service_role;
