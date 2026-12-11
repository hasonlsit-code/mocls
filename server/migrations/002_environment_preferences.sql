alter table public.member_settings
  add column if not exists preferred_time text
    check (preferred_time in ('morning', 'noon', 'sunset', 'night')),
  add column if not exists preferred_weather text
    check (preferred_weather in ('clear', 'drizzle', 'storm', 'snow', 'autumn'));
