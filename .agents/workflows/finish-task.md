---
description: Verify, document and commit a finished task
---
# Finish task

1. Run `npm run typecheck`, `npm run lint`, and `npm test -- --silent --maxWorkers=2` (with Node `>= 22.13.0`); fix all errors before finishing.
2. If Supabase SQL migrations changed, run `supabase test db`. If local SQLite migrations changed, verify `persistenceBoot.test.ts` & `migrations.test.ts`.
3. Confirm no raw hex colors exist outside `src/theme/` and no `.env` secrets are staged.
4. Confirm loading, empty, error, and offline/local-first behaviors exist for modified screens.
5. Update `docs/TASKS.md`, `docs/LESSONS.md`, and `docs/DECISIONS.md` when relevant.
6. Commit with a conventional commit message and summarize verified results.
