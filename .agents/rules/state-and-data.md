# State and data

- Server state (anything from Supabase): TanStack Query. One query key factory per feature in `src/features/<name>/queryKeys.ts`.
- Client/UI state (lock state, current draft, filters): Zustand, small stores per concern. Do not mirror server data into Zustand.
- Repository pattern: every table or bucket access lives in a `repository.ts`. Components and hooks never call `supabase.from(...)` directly.
- Repositories return typed, zod-validated data and throw typed errors (`AppError` with a `code`: `network`, `auth`, `forbidden`, `not_found`, `limit_reached`, `unknown`).
- Offline: writes go to expo-sqlite first (drafts and a pending-sync queue), then sync. Reads show cached data immediately and refresh in the background. See docs/ARCHITECTURE.md.
- Mutations use optimistic updates only for text edits and mood changes. Media uploads show progress and are retried, never silently dropped.
- Plan limits are checked through `src/config/plans.ts` helpers (`canAddVoice(plan, seconds)` etc.), never with inline numbers.
- Handle every query state in UI: loading, empty, error, offline.
