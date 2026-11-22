-- pgTAP unit tests for auth signup trigger (T2.6)
begin;

select plan(5);

-- 1. Insert a brand new user into auth.users simulating signup
\set new_user_id '77777777-7777-7777-7777-777777777777'

insert into auth.users (id, email, raw_user_meta_data)
values (
  '77777777-7777-7777-7777-777777777777'::uuid,
  'newuser@example.com',
  '{"full_name": "Aarav Sharma"}'::jsonb
);

-- 2. Verify profiles row exists
select is(
  (select count(*)::int from public.profiles where id = '77777777-7777-7777-7777-777777777777'::uuid),
  1,
  'Profile automatically created on user signup'
);

-- 3. Verify profiles display_name extracted from metadata
select is(
  (select display_name from public.profiles where id = '77777777-7777-7777-7777-777777777777'::uuid),
  'Aarav Sharma',
  'Profile display_name populated from user metadata'
);

-- 4. Verify notification_prefs row exists with default reminder time
select is(
  (select count(*)::int from public.notification_prefs where user_id = '77777777-7777-7777-7777-777777777777'::uuid),
  1,
  'Notification preferences automatically created on user signup'
);

select is(
  (select preferred_time from public.notification_prefs where user_id = '77777777-7777-7777-7777-777777777777'::uuid),
  '20:00:00'::time,
  'Notification preferred_time defaults to 20:00:00'
);

-- 5. Verify subscriptions row exists with free tier
select is(
  (select plan::text from public.subscriptions where user_id = '77777777-7777-7777-7777-777777777777'::uuid),
  'free',
  'Subscription plan automatically initialized to free tier'
);

select * from finish();
rollback;
