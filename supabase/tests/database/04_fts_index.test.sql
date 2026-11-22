-- pgTAP and EXPLAIN test for Full-Text Search and GIN indexes (T2.5)
begin;

select plan(4);

-- 1. Verify GIN index exists on memories(search)
select has_index(
  'public',
  'memories',
  'idx_memories_search',
  'memories has GIN index idx_memories_search on generated search column'
);

-- 2. Verify GIN index exists on memory_items(search)
select has_index(
  'public',
  'memory_items',
  'idx_memory_items_search',
  'memory_items has GIN index idx_memory_items_search on generated search column'
);

-- 3. Verify generated tsvector column values
insert into auth.users (id, email) values
  ('66666666-6666-6666-6666-666666666666'::uuid, 'fts@example.com')
on conflict (id) do nothing;

insert into public.profiles (id, display_name) values
  ('66666666-6666-6666-6666-666666666666'::uuid, 'FTS User')
on conflict (id) do nothing;

insert into public.memories (id, owner_id, memory_date, title) values
  ('ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid, '66666666-6666-6666-6666-666666666666'::uuid, '2026-06-15', 'Sunset at Gokarna beach');

insert into public.memory_items (id, memory_id, author_id, type, body, caption) values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'::uuid, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid, '66666666-6666-6666-6666-666666666666'::uuid, 'text', 'Walking on the soft sand while listening to waves', 'Golden hour photo');

-- Verify memories search column matches 'gokarna'
select is(
  (select count(*)::int from public.memories where search @@ to_tsquery('english', 'gokarna')),
  1,
  'Memories search tsvector correctly indexes title'
);

-- Verify memory_items search column matches 'waves' and 'golden'
select is(
  (select count(*)::int from public.memory_items where search @@ to_tsquery('english', 'waves & golden')),
  1,
  'Memory items search tsvector correctly indexes body and caption'
);

select * from finish();
rollback;
