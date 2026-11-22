-- Tap a Day: Milestone M2 - Initial Schema Migration (T2.1)
-- Tables: profiles, memories, memory_items, memory_members, notification_prefs, subscriptions
-- Enums: mood_type, visibility_type, item_type, member_role, member_status, plan_type

-- Enable required extensions
create extension if not exists "uuid-ossp";

-- 1. Custom Enum Types
do $$ begin
  create type mood_type as enum (
    'happy',
    'calm',
    'excited',
    'grateful',
    'tired',
    'sad',
    'anxious',
    'loved'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type visibility_type as enum (
    'only_me',
    'selected_people',
    'private_group'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type item_type as enum (
    'text',
    'photo',
    'video',
    'voice'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type member_role as enum (
    'owner',
    'contributor',
    'viewer'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type member_status as enum (
    'pending',
    'accepted',
    'declined',
    'left',
    'removed'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type plan_type as enum (
    'free',
    'plus',
    'family'
  );
exception when duplicate_object then null; end $$;

-- 2. Helper Trigger Function: updated_at updater
create or replace function public.update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- 3. Table: profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  interests text[] default '{}'::text[],
  timezone text default 'UTC',
  lock_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.update_updated_at_column();

-- 4. Table: memories (one memory per owner per date)
create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  memory_date date not null,
  title text,
  mood public.mood_type,
  place_name text,
  lat double precision,
  lng double precision,
  is_highlight boolean not null default false,
  visibility public.visibility_type not null default 'only_me',
  trip_id uuid,
  search tsvector generated always as (to_tsvector('english', coalesce(title, ''))) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memories_owner_date_unique unique (owner_id, memory_date)
);

alter table public.memories enable row level security;

create index if not exists idx_memories_owner_date on public.memories (owner_id, memory_date);
create index if not exists idx_memories_search on public.memories using gin (search);

create or replace trigger set_memories_updated_at
  before update on public.memories
  for each row execute function public.update_updated_at_column();

-- 5. Table: memory_items
create table if not exists public.memory_items (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  type public.item_type not null,
  body text,
  storage_path text,
  caption text,
  duration_sec integer,
  size_bytes bigint not null default 0,
  sort_order integer not null default 0,
  search tsvector generated always as (
    to_tsvector('english', coalesce(body, '') || ' ' || coalesce(caption, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.memory_items enable row level security;

create index if not exists idx_memory_items_memory_sort on public.memory_items (memory_id, sort_order);
create index if not exists idx_memory_items_author on public.memory_items (author_id);
create index if not exists idx_memory_items_search on public.memory_items using gin (search);

create or replace trigger set_memory_items_updated_at
  before update on public.memory_items
  for each row execute function public.update_updated_at_column();

-- 6. Table: memory_members (forward-compatible for V2 collaborative memories)
create table if not exists public.memory_members (
  memory_id uuid not null references public.memories(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.member_role not null default 'contributor',
  status public.member_status not null default 'pending',
  invited_by uuid references public.profiles(id) on delete set null,
  invited_at timestamptz not null default now(),
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (memory_id, user_id)
);

alter table public.memory_members enable row level security;

create index if not exists idx_memory_members_user on public.memory_members (user_id, status);

create or replace trigger set_memory_members_updated_at
  before update on public.memory_members
  for each row execute function public.update_updated_at_column();

-- 7. Table: notification_prefs
create table if not exists public.notification_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  daily_prompt boolean not null default true,
  on_this_day boolean not null default true,
  weekly_recap boolean not null default true,
  circle_prompt boolean not null default false,
  capsule boolean not null default false,
  shared_activity boolean not null default true,
  preferred_time time not null default '20:00:00',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.notification_prefs enable row level security;

create or replace trigger set_notification_prefs_updated_at
  before update on public.notification_prefs
  for each row execute function public.update_updated_at_column();

-- 8. Table: subscriptions
create table if not exists public.subscriptions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  plan public.plan_type not null default 'free',
  renews_at timestamptz,
  provider text,
  provider_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

create or replace trigger set_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.update_updated_at_column();
