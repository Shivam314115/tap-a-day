# Architecture

See `docs/diagrams/01-architecture.md` for the diagram.

## Layers (client)
1. Screens (`app/` routes + `src/features/*/components`): render only.
2. Hooks (TanStack Query + Zustand): orchestration and state.
3. Repositories (`repository.ts`): the only code that talks to Supabase or SQLite.
4. Platform wrappers (`src/platform/*`): the only code that imports native libraries.
5. Theme (`src/theme/`): the only source of visual values.

Dependency direction: screens -> hooks -> repositories -> platform/lib. Never upward.

## Backend (Supabase)
- Auth: email, phone OTP and Google. The client holds a JWT; RLS uses `auth.uid()`.
- Postgres: all data, RLS on every table (see `docs/DATA_MODEL.md`).
- Storage: private bucket `media`, signed URLs only.
- Edge Functions: `export-user-data` (ZIP/PDF), `check-entitlement`, `create-invite-link` (V2), `leave-shared-memory` (V2), `delete-account`.
- Scheduled jobs (V2+): weekly recap, circle prompts, capsule unlock.

## Offline strategy
- Local DB (expo-sqlite) holds: draft memories and items, a pending-sync queue, and a read cache of recent memories and the month/year summaries.
- Write path: user action -> write to SQLite (marked `pending`) -> UI updates immediately -> sync worker uploads when online -> mark `synced`.
- Media: compress locally (image manipulator), queue upload with retry and backoff, show per-item status (pending, uploading, failed with retry). Never drop silently.
- Conflict policy: a memory has one owner; text fields use last-write-wins by `updated_at`. In shared memories (V2) each item has one author, so items do not conflict.
- Sync triggers: app start, app resume, connectivity regained, after each save.
- Reads: show cache first, refresh in the background, reconcile.

## App lock
- Set during onboarding (cannot skip). PIN hash + salt in secure store; biometrics via `src/platform/appLock`.
- Locks on cold start and every resume (default immediate). Backoff after 5 wrong PINs.
- Forgot PIN: re-authenticate with the account login, then set a new PIN (decision recorded in DECISIONS.md).

## Notifications
- Local scheduled notification at the user's chosen time, at most one per day, per-type toggles.
- V1: daily prompt only. V2: On this day, weekly recap, circle prompt, shared-memory activity (all share the single daily slot; priority order defined in DECISIONS.md).

## Search
- V1: Postgres full-text search (`tsvector` + GIN) over memory titles and text items; filters for date or year, place and mood. Falls back to local cache search when offline. Person filter arrives in V2.

## Export
- Edge Function builds a ZIP (JSON, markdown per day, original media) and an optional PDF for a date range, uploads to a temporary private path, returns a signed URL that expires within an hour, then deletes the file.

## Error handling
Typed `AppError` codes (`network`, `auth`, `forbidden`, `not_found`, `limit_reached`, `unknown`). UI maps codes to calm one-line messages. No content in logs.

## Platforms
Android first. iOS and a read-only web reader later; see `.agents/rules/platform-abstraction.md`.
