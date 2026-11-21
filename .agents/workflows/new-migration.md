---
description: Add a database migration with RLS and a policy test
---
# New migration

1. Create `supabase/migrations/<timestamp>_<name>.sql` (forward-only).
2. For every new table: `alter table ... enable row level security;` in the same file.
3. Write explicit policies for select, insert, update and delete using the helpers in `docs/DATA_MODEL.md`. Deny by default.
4. Add indexes for foreign keys and common filters.
5. Write a policy test in `supabase/tests/` covering: owner, stranger, accepted contributor, accepted viewer, pending, declined and removed member.
6. Run `supabase db reset` locally and `supabase test db`.
7. Update `docs/DATA_MODEL.md` and the ER diagram in `docs/diagrams/02-er-diagram.md` if the model changed.
8. Never apply changes to production from this workflow; tell the developer to run `supabase db push`.
