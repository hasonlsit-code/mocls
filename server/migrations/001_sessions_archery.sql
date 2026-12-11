BEGIN;

ALTER TABLE public.member_sessions ADD COLUMN IF NOT EXISTS exclusive_slot boolean NOT NULL DEFAULT false;

WITH ordered AS (
  SELECT id, row_number() OVER (PARTITION BY member_id ORDER BY last_seen_at DESC, expires_at DESC, id) AS rank
  FROM public.member_sessions
  WHERE expires_at > now() AND NOT exclusive_slot
    AND NOT EXISTS (
      SELECT 1 FROM public.member_sessions existing
      WHERE existing.member_id = member_sessions.member_id AND existing.exclusive_slot
    )
)
UPDATE public.member_sessions sessions
SET exclusive_slot = true
FROM ordered
WHERE sessions.id = ordered.id AND ordered.rank = 1;

UPDATE public.member_sessions
SET expires_at = now()
WHERE NOT exclusive_slot AND expires_at > now();

ALTER TABLE public.member_sessions ALTER COLUMN exclusive_slot SET DEFAULT true;
CREATE UNIQUE INDEX IF NOT EXISTS campfire_one_session_per_member
  ON public.member_sessions (member_id) WHERE exclusive_slot;

CREATE TABLE IF NOT EXISTS public.campfire_archery_scores (
  member_id uuid PRIMARY KEY REFERENCES public.members(id) ON DELETE CASCADE,
  best_score integer NOT NULL DEFAULT 0 CHECK (best_score BETWEEN 0 AND 1120),
  best_at timestamptz,
  challenge_id uuid,
  challenge_seed bigint,
  started_at timestamptz,
  last_round uuid,
  last_score integer CHECK (last_score BETWEEN 0 AND 1120),
  last_improved boolean,
  CHECK ((challenge_id IS NULL AND challenge_seed IS NULL AND started_at IS NULL)
    OR (challenge_id IS NOT NULL AND challenge_seed IS NOT NULL AND started_at IS NOT NULL))
);

ALTER TABLE public.campfire_archery_scores ADD COLUMN IF NOT EXISTS last_round uuid;
ALTER TABLE public.campfire_archery_scores ADD COLUMN IF NOT EXISTS last_score integer CHECK (last_score BETWEEN 0 AND 1120);
ALTER TABLE public.campfire_archery_scores ADD COLUMN IF NOT EXISTS last_improved boolean;

ALTER TABLE public.campfire_archery_scores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.campfire_archery_scores FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.campfire_archery_scores TO service_role;

COMMIT;
