# Supabase, RLS and migrations

- The schema changes only through files in `supabase/migrations/` (timestamped, forward-only). Never edit the production dashboard by hand.
- Every table has `enable row level security` in the same migration that creates it. A table without policies is denied by default; add explicit policies.
- Every policy has a test in `supabase/tests/` that proves: owner can access, stranger cannot, accepted member gets exactly their role's access, pending/declined/removed members get nothing.
- Use a `security definer` helper (for example `public.can_access_memory(memory_id, min_role)`) with a fixed `search_path` to avoid recursive policy lookups. Keep helpers minimal and tested.
- Never use the service role key in the app. Edge Functions may use it, and must still verify the caller's JWT and ownership before acting.
- Storage: one private bucket `media`. Path convention `{owner_id}/{memory_id}/{item_id}.{ext}`. No public URLs. The app requests signed URLs (short expiry, for example 10 minutes) and never stores them long-term.
- Index foreign keys and `(owner_id, memory_date)`. Full-text search uses a generated `tsvector` column with a GIN index.
- Deleting data: use `on delete cascade` deliberately and document it in docs/DATA_MODEL.md.
