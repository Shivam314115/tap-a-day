-- Tap a Day: Fixes and Invariants Migration (T14)
-- 1. Add dob (Date of Birth) column to profiles
alter table public.profiles add column if not exists dob date;

-- 2. Enhanced handle_new_user() trigger function to extract name, avatar, and dob from Google OAuth metadata
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 1. Auto-create or update user profile with Google metadata
  insert into public.profiles (id, display_name, avatar_url, dob)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      split_part(new.email, '@', 1),
      'User'
    ),
    coalesce(
      new.raw_user_meta_data->>'avatar_url',
      new.raw_user_meta_data->>'picture'
    ),
    case
      when (new.raw_user_meta_data->>'birthdate') is not null and (new.raw_user_meta_data->>'birthdate') ~ '^\d{4}-\d{2}-\d{2}$'
        then (new.raw_user_meta_data->>'birthdate')::date
      when (new.raw_user_meta_data->>'dob') is not null and (new.raw_user_meta_data->>'dob') ~ '^\d{4}-\d{2}-\d{2}$'
        then (new.raw_user_meta_data->>'dob')::date
      else null
    end
  )
  on conflict (id) do update set
    display_name = coalesce(excluded.display_name, profiles.display_name),
    avatar_url = coalesce(excluded.avatar_url, profiles.avatar_url),
    dob = coalesce(excluded.dob, profiles.dob);

  -- 2. Auto-create default notification preferences
  insert into public.notification_prefs (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  -- 3. Auto-create default free subscription
  insert into public.subscriptions (user_id, plan)
  values (new.id, 'free'::public.plan_type)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

-- 3. Fix Storage Policies on storage.objects for the private 'media' bucket
-- Allow user to upload, read, update, delete their own media folder ({owner_id}/{memory_id}/{item_id}.ext)
drop policy if exists "media_insert_policy" on storage.objects;
create policy "media_insert_policy"
  on storage.objects for insert
  with check (
    bucket_id = 'media' and
    auth.uid() is not null and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      public.can_access_memory(
        ((storage.foldername(name))[2])::uuid,
        'contributor'::public.member_role
      )
    )
  );

drop policy if exists "media_read_policy" on storage.objects;
create policy "media_read_policy"
  on storage.objects for select
  using (
    bucket_id = 'media' and
    auth.uid() is not null and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      public.can_access_memory(
        ((storage.foldername(name))[2])::uuid,
        'viewer'::public.member_role
      )
    )
  );

drop policy if exists "media_update_policy" on storage.objects;
create policy "media_update_policy"
  on storage.objects for update
  using (
    bucket_id = 'media' and
    auth.uid() is not null and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      owner = auth.uid() or
      public.is_memory_owner(((storage.foldername(name))[2])::uuid)
    )
  );

drop policy if exists "media_delete_policy" on storage.objects;
create policy "media_delete_policy"
  on storage.objects for delete
  using (
    bucket_id = 'media' and
    auth.uid() is not null and
    (
      (storage.foldername(name))[1] = auth.uid()::text or
      owner = auth.uid() or
      public.is_memory_owner(((storage.foldername(name))[2])::uuid)
    )
  );

-- 4. Constraint/Trigger: Invariant that memories older than 30 days cannot be inserted or edited
create or replace function public.check_memory_age_limit()
returns trigger
language plpgsql
security definer
as $$
begin
  if new.memory_date < (current_date - 30) then
    raise exception 'Memories older than 30 days cannot be created or edited (date: %)', new.memory_date;
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_memory_age_limit on public.memories;
create trigger enforce_memory_age_limit
  before insert or update on public.memories
  for each row execute function public.check_memory_age_limit();
