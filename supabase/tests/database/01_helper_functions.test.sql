-- pgTAP unit tests for helper functions: is_memory_owner and can_access_memory (T2.2)
begin;

select plan(18);

-- Insert test users into auth.users and profiles
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111'::uuid, 'owner@example.com'),
  ('22222222-2222-2222-2222-222222222222'::uuid, 'contrib@example.com'),
  ('33333333-3333-3333-3333-333333333333'::uuid, 'viewer@example.com'),
  ('44444444-4444-4444-4444-444444444444'::uuid, 'pending@example.com'),
  ('55555555-5555-5555-5555-555555555555'::uuid, 'stranger@example.com')
on conflict (id) do nothing;

insert into public.profiles (id, display_name) values
  ('11111111-1111-1111-1111-111111111111'::uuid, 'Owner User'),
  ('22222222-2222-2222-2222-222222222222'::uuid, 'Contributor User'),
  ('33333333-3333-3333-3333-333333333333'::uuid, 'Viewer User'),
  ('44444444-4444-4444-4444-444444444444'::uuid, 'Pending User'),
  ('55555555-5555-5555-5555-555555555555'::uuid, 'Stranger User')
on conflict (id) do nothing;

-- Insert a test memory owned by owner
insert into public.memories (id, owner_id, memory_date, title) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, '2026-01-01', 'Test Memory')
on conflict (id) do nothing;

-- Insert members with various roles and statuses
insert into public.memory_members (memory_id, user_id, role, status) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'contributor', 'accepted'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '33333333-3333-3333-3333-333333333333'::uuid, 'viewer', 'accepted'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '44444444-4444-4444-4444-444444444444'::uuid, 'contributor', 'pending');

-- 1. Tests for is_memory_owner
select is(
  public.is_memory_owner('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '11111111-1111-1111-1111-111111111111'::uuid),
  true,
  'Owner is identified as memory owner'
);

select is(
  public.is_memory_owner('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '55555555-5555-5555-5555-555555555555'::uuid),
  false,
  'Stranger is NOT memory owner'
);

select is(
  public.is_memory_owner('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '22222222-2222-2222-2222-222222222222'::uuid),
  false,
  'Accepted contributor is NOT memory owner'
);

-- 2. Tests for can_access_memory: Owner permissions
select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'viewer'),
  true,
  'Owner can access memory as viewer'
);

select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'contributor'),
  true,
  'Owner can access memory as contributor'
);

select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'owner'),
  true,
  'Owner can access memory as owner'
);

-- 3. Tests for can_access_memory: Stranger permissions
select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '55555555-5555-5555-5555-555555555555'::uuid, 'viewer'),
  false,
  'Stranger cannot access memory as viewer'
);

select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '55555555-5555-5555-5555-555555555555'::uuid, 'contributor'),
  false,
  'Stranger cannot access memory as contributor'
);

-- 4. Tests for can_access_memory: Accepted Contributor permissions
select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'viewer'),
  true,
  'Accepted contributor can access memory as viewer'
);

select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'contributor'),
  true,
  'Accepted contributor can access memory as contributor'
);

select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'owner'),
  false,
  'Accepted contributor cannot access memory as owner'
);

-- 5. Tests for can_access_memory: Accepted Viewer permissions
select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '33333333-3333-3333-3333-333333333333'::uuid, 'viewer'),
  true,
  'Accepted viewer can access memory as viewer'
);

select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '33333333-3333-3333-3333-333333333333'::uuid, 'contributor'),
  false,
  'Accepted viewer CANNOT access memory as contributor'
);

select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '33333333-3333-3333-3333-333333333333'::uuid, 'owner'),
  false,
  'Accepted viewer CANNOT access memory as owner'
);

-- 6. Tests for can_access_memory: Pending Member (Silent privacy rule!)
select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '44444444-4444-4444-4444-444444444444'::uuid, 'viewer'),
  false,
  'Pending member CANNOT access memory until invitation accepted'
);

select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, '44444444-4444-4444-4444-444444444444'::uuid, 'contributor'),
  false,
  'Pending member CANNOT contribute until invitation accepted'
);

-- 7. Edge cases: null arguments & invalid ids
select is(
  public.can_access_memory('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, null, 'viewer'),
  false,
  'Null user_id returns false'
);

select is(
  public.can_access_memory('99999999-9999-9999-9999-999999999999'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'viewer'),
  false,
  'Non-existent memory_id returns false'
);

select * from finish();
rollback;
