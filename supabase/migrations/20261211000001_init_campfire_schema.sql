-- ============================================================================
-- BÌNH NGUYÊN BÁN MUỐI — OUR LITTLE CAMPFIRE
-- Database Schema, Seed Data (7 Authorized Members), Indexes & Strict RLS
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. MEMBERS TABLE (Exactly 7 permanent seats)
CREATE TABLE IF NOT EXISTS public.members (
  id UUID PRIMARY KEY,
  full_name TEXT NOT NULL UNIQUE,
  seat_index INTEGER NOT NULL UNIQUE CHECK (seat_index BETWEEN 1 AND 7),
  avatar_color TEXT NOT NULL,
  avatar_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'Đang chill' CHECK (char_length(status) <= 60),
  pin_hash TEXT NULL,
  invite_token_hash TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Trigger to prevent inserting more than the 7 permanent authorized members
CREATE OR REPLACE FUNCTION public.enforce_seven_members_only()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF (SELECT count(*) FROM public.members) >= 7 THEN
    RAISE EXCEPTION 'Bình nguyên này chỉ có đúng 7 chiếc ghế cố định cho người nhà.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_seven_members ON public.members;
CREATE TRIGGER trg_enforce_seven_members
  BEFORE INSERT ON public.members
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_seven_members_only();

-- 2. MEMBER SESSIONS TABLE
CREATE TABLE IF NOT EXISTS public.member_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '14 days')
);

CREATE INDEX IF NOT EXISTS idx_member_sessions_member_id ON public.member_sessions(member_id);
CREATE INDEX IF NOT EXISTS idx_member_sessions_token_hash ON public.member_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_member_sessions_expires_at ON public.member_sessions(expires_at);

-- 3. MESSAGES TABLE
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(trim(content)) >= 1 AND char_length(content) <= 600),
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'system')),
  reply_to UUID NULL REFERENCES public.messages(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_created_at ON public.messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_member_id ON public.messages(member_id);

-- 4. MEMBER SETTINGS TABLE
CREATE TABLE IF NOT EXISTS public.member_settings (
  member_id UUID PRIMARY KEY REFERENCES public.members(id) ON DELETE CASCADE,
  ambient_volume NUMERIC(3, 2) NOT NULL DEFAULT 0.65 CHECK (ambient_volume >= 0 AND ambient_volume <= 1),
  music_volume NUMERIC(3, 2) NOT NULL DEFAULT 0.35 CHECK (music_volume >= 0 AND music_volume <= 1),
  preferred_environment TEXT NOT NULL DEFAULT 'starry_night'
    CHECK (preferred_environment IN ('sunset', 'starry_night', 'rainy_night', 'early_mist')),
  preferred_camera TEXT NOT NULL DEFAULT 'default'
    CHECK (preferred_camera IN ('default', 'panorama', 'campfire', 'my_seat')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. MEMBER REACTIONS TABLE
CREATE TABLE IF NOT EXISTS public.member_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  reaction_type TEXT NOT NULL
    CHECK (reaction_type IN ('wave', 'laugh', 'heart', 'salt', 'clown', 'sleepy', 'fire')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_member_reactions_created_at ON public.member_reactions(created_at DESC);

-- ============================================================================
-- SEED EXACTLY SEVEN AUTHORIZED MEMBERS
-- ============================================================================
INSERT INTO public.members (id, full_name, seat_index, avatar_color, avatar_config, status)
VALUES
  (
    '11111111-1111-4111-8111-000000000001',
    'Trần Xuân Phúc',
    1,
    '#879A82',
    '{"hairStyle":"parted","hairColor":"#231F20","scarfColor":"#D8C3A5","accessory":"scarf"}'::jsonb,
    'Đang chill'
  ),
  (
    '11111111-1111-4111-8111-000000000002',
    'Trần Việt Hoàng',
    2,
    '#8B5E3C',
    '{"hairStyle":"fluffy","hairColor":"#2B211B","scarfColor":"#EDE2CB","accessory":"hoodie"}'::jsonb,
    'Đang chill'
  ),
  (
    '11111111-1111-4111-8111-000000000003',
    'Chu Thái Sơn',
    3,
    '#4F6D8A',
    '{"hairStyle":"textured","hairColor":"#1E2229","scarfColor":"#C9B79C","accessory":"beanie"}'::jsonb,
    'Đang chill'
  ),
  (
    '11111111-1111-4111-8111-000000000004',
    'Nguyễn Khánh Lâm',
    4,
    '#7C3644',
    '{"hairStyle":"wavy","hairColor":"#261C1A","scarfColor":"#E6D5B8","accessory":"scarf"}'::jsonb,
    'Đang chill'
  ),
  (
    '11111111-1111-4111-8111-000000000005',
    'Hà Thái Sơn',
    5,
    '#E5D7BE',
    '{"hairStyle":"short","hairColor":"#2A231F","scarfColor":"#79593F","accessory":"collar"}'::jsonb,
    'Đang chill'
  ),
  (
    '11111111-1111-4111-8111-000000000006',
    'La Tiến Dân',
    6,
    '#3D434D',
    '{"hairStyle":"neat","hairColor":"#1A1C20","scarfColor":"#F6A34B","accessory":"hoodie"}'::jsonb,
    'Đang chill'
  ),
  (
    '11111111-1111-4111-8111-000000000007',
    'Quách Gia Được',
    7,
    '#607048',
    '{"hairStyle":"messy","hairColor":"#25201C","scarfColor":"#EDE2CB","accessory":"beanie"}'::jsonb,
    'Đang chill'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.member_settings (member_id)
SELECT id FROM public.members
ON CONFLICT (member_id) DO NOTHING;

-- ============================================================================
-- SESSION AUTHORIZATION HELPER & STRICT ROW LEVEL SECURITY (RLS)
-- Unauthenticated requests have NO read/write access to any table.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.current_campfire_member_id()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  raw_headers TEXT;
  session_token TEXT;
  hashed_token TEXT;
  resolved_member UUID;
BEGIN
  -- 1. Check JWT claim if signed via custom Supabase JWT
  BEGIN
    resolved_member := NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'campfire_member_id', '')::uuid;
    IF resolved_member IS NOT NULL THEN
      RETURN resolved_member;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    resolved_member := NULL;
  END;

  -- 2. Check custom session header validated against member_sessions
  BEGIN
    raw_headers := current_setting('request.headers', true);
    IF raw_headers IS NULL OR raw_headers = '' THEN
      RETURN NULL;
    END IF;
    session_token := raw_headers::jsonb ->> 'x-campfire-session';
    IF session_token IS NULL OR char_length(session_token) < 24 THEN
      RETURN NULL;
    END IF;

    hashed_token := encode(digest(session_token, 'sha256'), 'hex');

    SELECT ms.member_id
      INTO resolved_member
      FROM public.member_sessions ms
     WHERE ms.token_hash = hashed_token
       AND ms.expires_at > now()
     LIMIT 1;

    RETURN resolved_member;
  EXCEPTION WHEN OTHERS THEN
    RETURN NULL;
  END;
END;
$$;

ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_reactions ENABLE ROW LEVEL SECURITY;

-- Block all unauthenticated reads; allow authenticated members to read the 7 seats
CREATE POLICY "members_select_authorized_only"
  ON public.members
  FOR SELECT
  USING (public.current_campfire_member_id() IS NOT NULL);

-- Only allow a member to update their own status/avatar_config
CREATE POLICY "members_update_own_status"
  ON public.members
  FOR UPDATE
  USING (id = public.current_campfire_member_id())
  WITH CHECK (id = public.current_campfire_member_id());

-- member_sessions: strictly managed via Edge Functions (service_role), own session readable
CREATE POLICY "sessions_select_own"
  ON public.member_sessions
  FOR SELECT
  USING (member_id = public.current_campfire_member_id());

-- messages: only authorized sessions can read; sender identity must equal validated session member_id
CREATE POLICY "messages_select_authorized"
  ON public.messages
  FOR SELECT
  USING (public.current_campfire_member_id() IS NOT NULL);

CREATE POLICY "messages_insert_own_member_id"
  ON public.messages
  FOR INSERT
  WITH CHECK (member_id = public.current_campfire_member_id());

-- Soft-delete own messages only
CREATE POLICY "messages_soft_delete_own"
  ON public.messages
  FOR UPDATE
  USING (member_id = public.current_campfire_member_id())
  WITH CHECK (member_id = public.current_campfire_member_id());

-- member_settings: strictly private to each member
CREATE POLICY "settings_select_own"
  ON public.member_settings
  FOR SELECT
  USING (member_id = public.current_campfire_member_id());

CREATE POLICY "settings_upsert_own"
  ON public.member_settings
  FOR INSERT
  WITH CHECK (member_id = public.current_campfire_member_id());

CREATE POLICY "settings_update_own"
  ON public.member_settings
  FOR UPDATE
  USING (member_id = public.current_campfire_member_id())
  WITH CHECK (member_id = public.current_campfire_member_id());

-- member_reactions: authorized members can read & insert own reactions
CREATE POLICY "reactions_select_authorized"
  ON public.member_reactions
  FOR SELECT
  USING (public.current_campfire_member_id() IS NOT NULL);

CREATE POLICY "reactions_insert_own"
  ON public.member_reactions
  FOR INSERT
  WITH CHECK (member_id = public.current_campfire_member_id());

-- Enable Supabase Realtime publication for messages, members (status changes), and reactions
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.member_reactions;
