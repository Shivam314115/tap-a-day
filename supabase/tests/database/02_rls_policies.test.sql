-- pgTAP unit tests for Row Level Security policies (T2.3)
begin;

select plan(23);

-- Deterministic test UUIDs
\set owner_id '11111111-1111-1111-1111-111111111111'
\set contrib_id '22222222-2222-2222-2222-222222222222'
\set viewer_id '33333333-3333-3333-3333-333333333333'
\set pending_id '44444444-4444-4444-4444-444444444444'
\set stranger_id '55555555-5555-5555-5555-555555555555'
\set memory_id 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
\set item_owner_id 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
\set item_contrib_id 'cccccccc-cccc-cccc-cccc-cccccccccccc'

-- Seed test users in auth.users and public.profiles
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111'::uuid, 'owner@example.com'),
  ('22222222-2222-2222-2222-222222222222'::uuid, 'contrib@example.com'),
  ('33333333-3333-3333-3333-333333333333'::uuid, 'viewer@example.com'),
  ('44444444-4444-4444-4444-444444444444'::uuid, 'pending@example.com'),
  ('55555555-5555-5555-5555-555555555555'::uuid, 'stranger@example.com')
on conflict (id) do nothing;

insert into public.profiles (id, display_name) values
  ('11111111-1111-1111-1111-111111111111'::uuid, 'Owner Profile'),
  ('22222222-2222-2222-2222-222222222222'::uuid, 'Contrib Profile'),
  ('33333333-3333-3333-3333-333333333333'::uuid, 'Viewer Profile'),
  ('44444444-4444-4444-4444-444444444444'::uuid, 'Pending Profile'),
  ('55555555-5555-5555-5555-555555555555'::uuid, 'Stranger Profile')
on conflict (id) do nothing;

insert into public.notification_prefs (user_id) values
  ('11111111-1111-1111-1111-111111111111'::uuid),
  ('55555555-5555-5555-5555-555555555555'::uuid)
on conflict (user_id) do nothing;

insert into public.subscriptions (user_id, plan) values
  ('11111111-1111-1111-1111-111111111111'::uuid, 'free'),
  ('55555555-5555-5555-5555-555555555555'::uuid, 'plus')
on conflict (user_id) do nothing;

-- Insert baseline memory and items
insert into public.memories (id, owner_id, memory_date, title) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, '2026-01-01', 'RLS Test Memory')
on conflict (id) do nothing;

insert into public.memory_items (id, memory_id, author_id, type, body) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'text', 'Owner Item');

insert into public.memory_members (memory_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'contributor', 'accepted'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '33333333-3333-3333-3333-333333333333'::uuid, 'viewer', 'accepted'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '44444444-4444-4444-4444-444444444444'::uuid, 'contributor', 'pending');

-- 1. Test as Stranger (uid = stranger_id)
set local role authenticated;
set local "request.jwt.claim.sub" to '55555555-5555-5555-5555-555555555555';

-- Stranger cannot read other profiles
select is(
  (select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'::uuid),
  0,
  'Stranger cannot read owner profile'
);

-- Stranger can read own profile
select is(
  (select count(*)::int from public.profiles where id = '55555555-5555-5555-5555-555555555555'::uuid),
  1,
  'Stranger can read own profile'
);

-- Stranger cannot read owner memory
select is(
  (select count(*)::int from public.memories where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  0,
  'Stranger cannot read owner memory'
);

-- Stranger cannot read memory items
select is(
  (select count(*)::int from public.memory_items where memory_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  0,
  'Stranger cannot read memory items'
);

-- Stranger cannot insert item into owner memory
prepare insert_item_stranger as
  insert into public.memory_items (memory_id, author_id, type, body) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '55555555-5555-5555-5555-555555555555'::uuid, 'text', 'Intruder item');
select throws_ok(
  'insert_item_stranger',
  '42501',
  null,
  'Stranger cannot insert item into unshared memory'
);

-- Stranger cannot read or write others notification prefs
select is(
  (select count(*)::int from public.notification_prefs where user_id = '11111111-1111-1111-1111-111111111111'::uuid),
  0,
  'Stranger cannot read other notification prefs'
);

-- Stranger cannot write to subscriptions directly
prepare insert_sub_stranger as
  insert into public.subscriptions (user_id, plan) values
  ('55555555-5555-5555-5555-555555555555'::uuid, 'family');
select throws_ok(
  'insert_sub_stranger',
  '42501',
  null,
  'Clients cannot insert subscriptions directly'
);

-- 2. Test as Pending Member (uid = pending_id)
set local "request.jwt.claim.sub" to '44444444-4444-4444-4444-444444444444';

-- Pending member sees their own invitation in memory_members
select is(
  (select count(*)::int from public.memory_members where memory_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid and user_id = '44444444-4444-4444-4444-444444444444'::uuid),
  1,
  'Pending member sees their invitation in memory_members'
);

-- Pending member CANNOT see the memory itself
select is(
  (select count(*)::int from public.memories where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  0,
  'Pending member CANNOT read memory content before accepting'
);

-- Pending member CANNOT see memory items
select is(
  (select count(*)::int from public.memory_items where memory_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  0,
  'Pending member CANNOT read memory items before accepting'
);

-- 3. Test as Accepted Viewer (uid = viewer_id)
set local "request.jwt.claim.sub" to '33333333-3333-3333-3333-333333333333';

-- Viewer CAN read memory
select is(
  (select count(*)::int from public.memories where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  1,
  'Accepted viewer CAN read memory'
);

-- Viewer CAN read items
select is(
  (select count(*)::int from public.memory_items where memory_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  1,
  'Accepted viewer CAN read items'
);

-- Viewer CANNOT insert items
prepare insert_item_viewer as
  insert into public.memory_items (memory_id, author_id, type, body) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '33333333-3333-3333-3333-333333333333'::uuid, 'text', 'Viewer attempt item');
select throws_ok(
  'insert_item_viewer',
  '42501',
  null,
  'Accepted viewer CANNOT insert items'
);

-- Viewer CANNOT update the memory title
update public.memories set title = 'Hacked' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid;
select is(
  (select title from public.memories where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  'RLS Test Memory',
  'Accepted viewer CANNOT update memory title'
);

-- 4. Test as Accepted Contributor (uid = contrib_id)
set local "request.jwt.claim.sub" to '22222222-2222-2222-2222-222222222222';

-- Contributor CAN read memory and items
select is(
  (select count(*)::int from public.memories where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  1,
  'Accepted contributor CAN read memory'
);

-- Contributor CAN insert their own item
insert into public.memory_items (id, memory_id, author_id, type, body) values
  ('cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'text', 'Contributor Item');
select is(
  (select count(*)::int from public.memory_items where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid),
  1,
  'Accepted contributor CAN insert own item'
);

-- Contributor CAN update their own item
update public.memory_items set body = 'Updated Contributor Item' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid;
select is(
  (select body from public.memory_items where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid),
  'Updated Contributor Item',
  'Accepted contributor CAN update own item'
);

-- Contributor CANNOT update owner item
update public.memory_items set body = 'Hacked Owner Item' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid;
select is(
  (select body from public.memory_items where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid),
  'Owner Item',
  'Accepted contributor CANNOT update items authored by others'
);

-- Contributor CAN delete their own item
delete from public.memory_items where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid;
select is(
  (select count(*)::int from public.memory_items where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid),
  0,
  'Accepted contributor CAN delete own item'
);

-- Contributor CANNOT delete owner item
delete from public.memory_items where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid;
select is(
  (select count(*)::int from public.memory_items where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid),
  1,
  'Accepted contributor CANNOT delete items authored by others'
);

-- 5. Test as Owner (uid = owner_id)
set local "request.jwt.claim.sub" to '11111111-1111-1111-1111-111111111111';

-- Owner can update their memory
update public.memories set title = 'Owner Updated Title' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid;
select is(
  (select title from public.memories where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  'Owner Updated Title',
  'Owner CAN update own memory title'
);

-- Owner can delete own memory
delete from public.memories where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid;
select is(
  (select count(*)::int from public.memories where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  0,
  'Owner CAN delete own memory'
);

-- Items cascade deleted with memory
select is(
  (select count(*)::int from public.memory_items where memory_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  0,
  'Memory items cascade deleted when owner deletes memory'
);

select * from finish();
rollback;
