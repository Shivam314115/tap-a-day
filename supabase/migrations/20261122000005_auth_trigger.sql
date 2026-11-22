-- Tap a Day: Milestone M2 - Auto-create profiles and notification_prefs on signup (T2.6)

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 1. Auto-create user profile
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      split_part(new.email, '@', 1),
      'User'
    )
  )
  on conflict (id) do nothing;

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

-- Attach trigger to auth.users after insert
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
