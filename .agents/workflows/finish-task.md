---
description: Verify, document and commit a finished task
---
# Finish task

1. Run `npx tsc --noEmit`, `npm run lint`, `npm test`. Fix failures before continuing.
2. If the task touched the database, run `supabase test db` and confirm every new table has RLS and a policy test.
3. Grep for hex color literals and magic visual numbers outside `src/theme/`; fix any.
4. Check light mode, dark mode and 2.0x text scale for each screen touched (describe what you checked).
5. Confirm loading, empty, error and offline states exist for each screen touched.
6. Tick the task in `docs/TASKS.md`. Add a line to `docs/LESSONS.md` if you hit a problem. Add non-obvious choices to `docs/DECISIONS.md`.
7. Commit with a conventional commit message. Never commit secrets.
8. Reply using: What I did / Files changed / How to verify / Next step and question.
