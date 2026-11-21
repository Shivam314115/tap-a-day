---
description: Audit privacy, RLS, storage and logging
---
# Security review

1. List every table and confirm RLS is enabled and policies match `docs/PERMISSIONS.md`.
2. Re-run `supabase test db`. Report any table without a policy test.
3. Check the storage bucket is private and the app only uses signed URLs with short expiry.
4. Grep the repo for the service role key, API secrets, `console.log` of user content, and hard-coded URLs with tokens.
5. Confirm app lock triggers on resume and cold start, and PIN data is only in secure store.
6. Confirm no screen or API exposes a memory without an accepted invitation.
7. Confirm export and account deletion work on the Free plan.
8. Confirm at most one notification per day is scheduled and each type is toggleable.
9. Report findings as: Critical / Should fix / Nice to have. Do not fix anything without the developer's go-ahead except trivial issues in files you just changed.
