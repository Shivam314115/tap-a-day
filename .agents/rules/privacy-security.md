# Privacy and security

- Private by default: new memories use `visibility = 'only_me'`.
- App lock: PIN (hashed with a per-user salt, stored in secure store, never in SQLite or Supabase) and/or biometrics via the `src/platform/appLock` wrapper. Lock on every app resume and cold start. Back off after repeated wrong PINs. Hide content in the app switcher where the OS allows it.
- Never log memory content, captions, titles, places, people names, tokens or signed URLs. Logs may contain ids and error codes only.
- No third-party analytics or crash reporting that captures content. If crash reporting is added, scrub all user content first and record the decision in docs/DECISIONS.md.
- Signed URLs only for media; never cache them to disk beyond their expiry.
- Secrets: only `EXPO_PUBLIC_*` anon values in the app. Everything else lives in Supabase secrets or EAS secrets. `.env` is git-ignored; `.env.example` is committed.
- Export and account deletion must work for every user on every plan, always. Deletion removes database rows and storage objects.
- Do not add any feature that exposes a memory to anyone without an accepted invitation.
- Dependencies: prefer well-maintained packages, pin versions, and note new native dependencies in docs/DECISIONS.md.
