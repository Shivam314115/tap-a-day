-- Tap a Day: Add avatar_url to profiles table
alter table public.profiles add column if not exists avatar_url text;
