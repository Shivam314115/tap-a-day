# Tap a Day: Agent Guide

Tagline: *"Tap a day. Relive it."*
A private-by-default, **local-first** memory calendar built in React Native (Expo SDK 58). Every date opens a paper-notebook vault of handwritten notes, moods, photos, videos, voice notes, and pinned places.

## Stack (verified in `package.json`)
- **Framework**: React Native `0.88.1`, React `19.3.0`, Expo SDK `~58.1.1`, TypeScript strict (`~6.0.3`), Node.js `>= 22.13.0`
- **Navigation**: `expo-router` (`~58.0.34`) with file-based routes in `app/`
- **Local Persistence**: `expo-sqlite` (`tapaday.db` migrated via `runLocalMigrations()` in `app/_layout.tsx`), `@react-native-async-storage/async-storage`, `expo-secure-store` + `expo-local-authentication` (App Lock)
- **Local Media & Video**:
  - `expo-file-system` (`documentDirectory/tapaday_media/`), `expo-media-library`, `expo-image-picker`, `expo-image-manipulator`
  - `expo-video` (`useVideoPlayer`, `VideoView`), `expo-video-thumbnails`, `expo-audio`
- **Client State**: `zustand`, `date-fns`, `react-native-svg`
- **Cloud Layer (Deferred to Paid Tier)**: `@supabase/supabase-js` remains configured for optional Auth, SQL/RLS schema readiness, and future Paid Cloud Sync Tier (`CLOUD_SYNC_IMPLEMENTED = false` in `src/features/sync/cloudSyncConfig.ts`)
- **Styling**: `StyleSheet` using design tokens from `src/theme/` only (zero raw hex colors outside `src/theme/`)
- **Testing & Linting**: Jest + React Native Testing Library (`^14.1.0`), ESLint (`eslint-config-expo`), Prettier

## Folder Structure
```text
app/                 Expo Router routes & UI screens (tabs, write, photos, video, voice, place, day, story, backup, year)
src/
  features/          Domain repositories, media manager, sync config, search, backup/export, auth, profile
    media/           localMediaManager.ts (tapaday_media/ + zero-copy gallery links), resolveMediaUri.ts
    memories/        localMemoryRepository.ts, heatmapUtils.ts, streak.ts
    photos/          photoUploadQueue.ts (local-first storage + gated cloud queue), photoUploadRepository.ts
    sync/            cloudSyncConfig.ts, syncWorker.ts, syncQueueRepository.ts
    backup/          backupService.ts, exportService.ts (JSON), deleteAccountService.ts
  components/        Shared Notebook UI (NotebookBackground, PaperSurface, PaperNote, PolaroidCard, VideoMemoryCard, VoiceNoteCard, MoodChip, AddSheet, ...)
  theme/             colors.ts, typography.ts, fonts.ts, journalFontStore.ts, moodPalette.ts, heatmapPalette.ts, shadows.ts, theme.ts
  platform/          Wrapped native APIs (localDb/, audio/, imagePicker/, imageCompressor/, location/, notifications/, appLock/, secureStore/, crypto/, network/)
  config/            plans.ts (future cloud tier quotas), prompts.ts, interests.ts
  lib/               supabase.ts, storage.ts
supabase/            Deferred backend SQL migrations, Edge Functions, and RLS tests (reserved for Paid Cloud Tier)
docs/                Product, architecture, data model, design tokens, diagrams
.agents/rules/       Workspace engineering conventions
.agents/workflows/   Workflow checklists
```

## Commands
- **Start Metro / Expo**: `npx expo start --localhost --android` (or `npm start`)
- **Typecheck**: `npm run typecheck` (`tsc --noEmit`)
- **Lint**: `npm run lint` (`eslint .`)
- **Tests**: `npm test` (or `npm test -- --silent --maxWorkers=2`)
- **Android Native Release Build**: `npx expo prebuild --platform android && cd android && ./gradlew assembleRelease`

## Non-Negotiable Product & Architecture Rules
1. **Local-First Privacy**: Users can journal fully offline with zero mandatory cloud login or cloud uploads. Do not require Supabase Storage or remote sync for local capture/viewing.
2. **App Media Folder & Zero Gallery Duplication**:
   - In-app camera/mic captures move into `FileSystem.documentDirectory/tapaday_media/{photos,videos,voice,thumbs}/` and remove temp cache files without duplicating to the device Gallery.
   - Gallery attachments link external gallery references (`media_source = 'external_gallery'`, `external_asset_id`) and delete `ImagePicker` cache temps without copying into `tapaday_media/`.
   - Deleting an entry deletes `app_folder` files only; never delete a user's external Gallery file.
3. **Database Boot Integrity**: `runLocalMigrations()` must complete before UI queries execute (`app/_layout.tsx`), and native SQLite errors must never silently split writes to RAM `InMemoryDatabase`.
4. **Theme Token Discipline**: Zero raw hex strings outside `src/theme/`. Preserve light & dark mode contrast (`>= 4.5:1`), 200% text scaling compatibility, and non-bold weights on handwriting fonts (`ShadowsIntoLight_400Regular`, `IndieFlower_400Regular`, `DawningofaNewDay_400Regular`).
5. **No Secrets / No Flutter**: Never commit Supabase service role keys or secrets.

## Definition of Done
1. `npm run typecheck`, `npm run lint`, and `npm test -- --silent --maxWorkers=2` pass with zero errors.
2. All local UI & persistence flows work offline (`CLOUD_SYNC_IMPLEMENTED = false`).
3. New or changed non-trivial behaviors have unit/component tests.
4. Relevant documentation (`docs/`, `README.md`, `AGENTS.md`) matches the codebase.

## Doc Index
| File | Purpose |
|---|---|
| `docs/ARCHITECTURE.md` | System layers, local-first SQLite + `tapaday_media/`, deferred Paid Cloud Tier |
| `docs/DATA_MODEL.md` | Local SQLite tables (`local_memories`, `local_memory_items`, etc.) + Supabase schema |
| `docs/SCREENS.md` | Current app routes, 4 bottom tabs, capture screens (`/write`, `/photos`, `/video`, `/voice`, `/place`) |
| `docs/FLOWS.md` | Onboarding, local-first capture, zero-copy gallery linking, JSON backup export |
| `docs/DESIGN_SYSTEM.md` & `docs/design/DESIGN_TOKENS.md` | Paper Notebook palette, typography, paper elevation, and components |
| `docs/DECISIONS.md` | Architecture decision records (ADRs) |
| `docs/TASKS.md` | Milestone & upgrade log |
| `docs/diagrams/*.md` | Architecture, ER, navigation, and capture flow diagrams |
