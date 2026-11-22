-- pgTAP unit tests for storage bucket and policies (T2.4)
begin;

select plan(7);

-- Seed users, profiles, and memory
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

insert into public.memories (id, owner_id, memory_date, title) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, '2026-01-01', 'Storage Test Memory')
on conflict (id) do nothing;

insert into public.memory_members (memory_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'contributor', 'accepted'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '33333333-3333-3333-3333-333333333333'::uuid, 'viewer', 'accepted'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '44444444-4444-4444-4444-444444444444'::uuid, 'contributor', 'pending')
on conflict (memory_id, user_id) do nothing;

-- 1. Check bucket exists and is private
select is(
  (select public from storage.buckets where id = 'media'),
  false,
  'Media bucket is private (not public)'
);

-- Seed an object into storage.objects
insert into storage.objects (id, bucket_id, name, owner, metadata) values
  (
    '00000000-0000-0000-0000-000000000001'::uuid,
    'media',
    '11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/photo1.jpg',
    '11111111-1111-1111-1111-111111111111'::uuid,
    '{"mimetype": "image/jpeg"}'::jsonb
  )
on conflict (id) do nothing;

-- 2. Test as Stranger
set local role authenticated;
set local "request.jwt.claim.sub" to '55555555-5555-5555-5555-555555555555';

select is(
  (select count(*)::int from storage.objects where id = '00000000-0000-0000-0000-000000000001'::uuid),
  0,
  'Stranger CANNOT read media object'
);

prepare stranger_upload as
  insert into storage.objects (bucket_id, name, owner) values
  ('media', '11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/stranger.jpg', '55555555-5555-5555-5555-555555555555'::uuid);
select throws_ok(
  'stranger_upload',
  '42501',
  null,
  'Stranger CANNOT upload to media bucket for unshared memory'
);

-- 3. Test as Pending Member
set local "request.jwt.claim.sub" to '44444444-4444-4444-4444-444444444444';

select is(
  (select count(*)::int from storage.objects where id = '00000000-0000-0000-0000-000000000001'::uuid),
  0,
  'Pending member CANNOT read media object'
);

-- 4. Test as Accepted Viewer
set local "request.jwt.claim.sub" to '33333333-3333-3333-3333-333333333333';

select is(
  (select count(*)::int from storage.objects where id = '00000000-0000-0000-0000-000000000001'::uuid),
  1,
  'Accepted viewer CAN read media object'
);

prepare viewer_upload as
  insert into storage.objects (bucket_id, name, owner) values
  ('media', '11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/viewer.jpg', '33333333-3333-3333-3333-333333333333'::uuid);
select throws_ok(
  'viewer_upload',
  '42501',
  null,
  'Accepted viewer CANNOT upload media object'
);

-- 5. Test as Owner
set local "request.jwt.claim.sub" to '11111111-1111-1111-1111-111111111111';

select is(
  (select count(*)::int from storage.objects where id = '00000000-0000-0000-0000-000000000001'::uuid),
  1,
  'Owner CAN read media object'
);

select * from finish();
rollback;
