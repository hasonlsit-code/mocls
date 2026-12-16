-- Session issuers must explicitly claim an exclusive slot.
-- The retired name-only Edge issuer omitted this field. Existing sessions are unaffected.
alter table public.member_sessions alter column exclusive_slot drop default;
