# Tap a Day: Agent Guide

Tagline: "Tap a day. Relive it."
A private-by-default, collaborative memory calendar for mobile. Every date opens a private vault of text, photos, videos, voice notes, moods, places and the people who were there.

Four pillars: Capture (a day in under a minute), Relive (calendar, heat-map, search, flashbacks), Share only with who was there (multi-perspective shared days), Keep forever (trips, printed books, time capsules, full export).

Source of truth: `docs/SPEC_SOURCE.md` (product), `docs/diagrams/` (structure and flows). If anything conflicts, stop and ask the developer. Never guess.

## Stack (fixed unless the developer approves a change; log changes in docs/DECISIONS.md)
- React Native + Expo (development builds, not Expo Go), TypeScript strict
- Expo Router (navigation), TanStack Query (server state), Zustand (client state), zod (validation), date-fns
- Supabase: Auth (email, phone, Google), Postgres with RLS on every table, private Storage buckets with signed URLs, Edge Functions
- expo-sqlite (offline drafts and cache), expo-secure-store + expo-local-authentication (app lock)
- Styling: StyleSheet with tokens from `src/theme/` only
- Tests: Jest + React Native Testing Library. Lint: ESLint + Prettier
- Android first (V1). Keep every line iOS-compatible and web-readable (V3/V4)

## Folder structure
```
app/                 Expo Router routes (thin: parse params, render a feature screen)
src/
  features/<name>/   components/ hooks/ repository.ts types.ts schemas.ts
  components/        shared UI (MoodChip, CalendarDayCell, HeatmapCell, MemoryCard, ...)
  theme/             ALL colors, typography, spacing, radii, motion
  platform/          wrappers around native libs, each with a TS interface
  config/            plans.ts (entitlements), prompts.ts (daily prompt bank), constants
  db/                expo-sqlite schema and local repositories
  lib/               supabase client, query client, utils
supabase/
  migrations/        SQL migrations (only way to change the schema)
  functions/         Edge Functions (export, entitlements, invites)
  tests/             RLS policy tests
docs/                project docs (see index below)
.agents/rules/       always-read rule files
.agents/workflows/   slash-command workflows
```
Features: auth, onboarding, home, capture (write/photo/voice/video/place), days, calendar, search, settings, export, sharing (V2), circles (V2), trips (V2), keepsakes (V3).

## Commands
- Run: `npx expo start --dev-client`
- Typecheck: `npx tsc --noEmit`
- Lint: `npm run lint`
- Test: `npm test`
- Android dev build: `eas build --profile development --platform android` (or `npx expo run:android`)
- Supabase local: `supabase start`, `supabase db reset`, `supabase db push`, `supabase test db`

## Non-negotiable product rules
- Private by default. Nothing is visible to anyone until the owner shares it and the invitee accepts. Declining an invite is silent.
- NOT a social network: no public feed, public profiles, follower counts, likes, public comments.
- No ads. Memories are never sold, analyzed for ads, or used for anything but the user's features.
- App lock (PIN/fingerprint) is set up during onboarding and enforced on every app resume.
- Encrypt in transit and at rest. Strict RLS on every table. Media only via short-lived signed URLs.
- Never hold data hostage: if a paid user lapses, never delete anything; only restrict NEW additions beyond free limits. Export (ZIP/PDF) and account deletion are free forever.
- Max one notification per day, at a user-chosen time, with a toggle per type.
- Streaks are gentle and never shaming; a missed day never resets or punishes.
- Capture must be possible in under 30 seconds.
- Contributors can edit/delete only their own additions. Anyone can leave a shared memory and take their own additions with them.
- No hard-coded colors, font sizes, spacing, radii or durations in components. Raw hex strings are allowed only inside `src/theme/`.
- Color is never the only carrier of meaning: every mood color is paired with a glyph and label.
- Every screen supports light and dark mode, text scaling up to 200%, and reduced motion.
- Every library that touches native APIs (local auth, notifications, maps, SQLite, audio, location, widgets) is wrapped in `src/platform/` behind a TypeScript interface. Screens import the interface, never the library.
- The Supabase service role key never appears in the app, repo or logs. Privileged work runs in Edge Functions.
- Native features (Google sign-in, local auth, widgets) need a development build. Flag any library needing custom native code before adding it.
- Do not use Android-only APIs without a wrapper and a documented fallback.
- don't use flutter anywhere.

## Scope control
- Build only the milestone in `docs/TASKS.md` that the developer named. Do not start V2/V3/V4 features.
- Schema may include later-phase tables (for example `memory_members`) from day one, with RLS, but no UI.
- Never invent requirements. Ask one specific question when something is ambiguous.

## Definition of done (every task)
1. `npx tsc --noEmit`, `npm run lint`, `npm test` all pass
2. New tables have RLS, policies and a policy test
3. No hard-coded visual values, no `any`, no secrets, no content in logs
4. Loading, empty and error states exist for every screen touched
5. Works in light and dark mode and at 2.0x text scale
6. `docs/TASKS.md` ticked, `docs/LESSONS.md` updated if a problem occurred, `docs/DECISIONS.md` updated for non-obvious choices
7. Committed with a conventional commit message

## Session protocol
- Start every session with `/start-task`. End with `/finish-task`.
- Before coding: list the files you will create or change.
- Bug reports: find the root cause first, explain it in 2-3 sentences, then fix.
- Reply format: 1) What I did 2) Files changed 3) How to verify 4) Next step and any question.

## Doc index (read only what the task needs)
| File | Read when |
|---|---|
| docs/PRD.md | Need product intent, audience, what the app is NOT |
| docs/ARCHITECTURE.md | Touching layers, offline sync, auth, lock, notifications |
| docs/DATA_MODEL.md | Touching the database, RLS, storage |
| docs/SCREENS.md | Building or changing any screen |
| docs/FLOWS.md | Implementing a user flow |
| docs/PERMISSIONS.md | Anything involving sharing, roles, privacy levels |
| docs/PLANS_ENTITLEMENTS.md | Anything with limits, plans, upgrade notes |
| docs/DESIGN_SYSTEM.md + docs/design/DESIGN_TOKENS.md | Any UI work |
| docs/ROADMAP.md | Checking what belongs in which version |
| docs/TASKS.md | Starting or finishing work |
| docs/DECISIONS.md | Making or checking a technical decision, open questions |
| docs/LESSONS.md | Before debugging, and after fixing a problem |
| docs/diagrams/*.md | Structure, ER, navigation, capture, sharing, entitlements |
