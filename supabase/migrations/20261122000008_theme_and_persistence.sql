-- Tap a Day: Add theme_mode to profiles for cross-session settings persistence
alter table public.profiles add column if not exists theme_mode text default 'system';
