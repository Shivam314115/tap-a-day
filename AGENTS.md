# Tap a Day: Agent Guide

Tagline: *"Tap a day. Relive it."*
A private-by-default, **local-first** memory calendar, pinch-zoomable physical scrapbook canvas, habit tracker, and offline AI journal built in React Native (Expo SDK 58).

## Stack (verified in `package.json`)
- **Framework**: React Native `0.88.1`, React `19.3.0`, Expo SDK `~58.1.1`, TypeScript strict (`~6.0.3`), Node.js `>= 22.13.0` (`v22.23.3` via `fnm` locally)
- **Navigation**: `expo-router` (`~58.0.34`) with file-based routes in `app/`
- **Local Persistence**: `expo-sqlite` (`tapaday.db` migrated via `runLocalMigrations()` in `app/_layout.tsx`, migrations `001`–`008`), `@react-native-async-storage/async-storage`, `expo-secure-store` + `expo-local-authentication` (App Lock)
- **Local Media & Video**:
  - `expo-file-system` (`documentDirectory/tapaday_media/`), `expo-media-library` (`/legacy`), `expo-image-picker`, `expo-image-manipulator`
  - `expo-video` (`useVideoPlayer`, `VideoView`), `expo-video-thumbnails`, `expo-audio`
- **Hardware & On-Device AI / OCR**:
  - `expo-device` (real physical RAM tier gating), `@react-native-ml-kit/text-recognition` (`recognize(uri, 'Latin')`), `llama.rn` (`n_ctx: 1024`, `n_threads: 2`, auto-unload)
- **Client State**: `zustand`, `date-fns`, `react-native-svg`
- **Cloud Layer (Deferred to Paid Tier)**: `@supabase/supabase-js` remains configured for optional Auth, SQL/RLS schema readiness, and future Paid Cloud Sync Tier (`CLOUD_SYNC_IMPLEMENTED = false` in `src/features/sync/cloudSyncConfig.ts`)
- **Styling**: `StyleSheet` using design tokens from `src/theme/` only (zero raw hex colors outside `src/theme/`)
- **Testing & Linting**: Jest + React Native Testing Library (`^14.1.0`), ESLint (`eslint-config-expo`), Prettier

## Folder Structure
```text
app/                 Expo Router routes & UI screens (tabs, write, photos, video, voice, place, day, story, backup, insights, year)
src/
  features/          Domain repositories, media manager, OCR, AI actions, tasks, organization, quick capture, User API, search, backup/export, auth, profile
    media/           localMediaManager.ts (tapaday_media/ + zero-copy gallery links), resolveMediaUri.ts
    memories/        localMemoryRepository.ts, heatmapUtils.ts, streak.ts
    ocr/             ocrService.ts, imageContextGenerator.ts (combines OCR + caption + daily notes -> ai_context)
    insights/        statsService.ts, ragRetriever.ts, summarizerEngine.ts
    tasks/           taskRepository.ts (local_tasks checklists + local_habits streak stats)
    userApi/         userApiFormatter.ts (User API v1.0 JSON snapshot builder)
    photos/          photoUploadQueue.ts (local-first storage + gated cloud queue), photoUploadRepository.ts
    sync/            cloudSyncConfig.ts, syncWorker.ts, syncQueueRepository.ts
    backup/          backupService.ts, exportService.ts (JSON), deleteAccountService.ts
  components/        Shared Notebook UI (NotebookBackground, PaperSurface, PaperNote, PolaroidCard, DraggablePolaroid/Video/Voice/InkNote, NotebookChecklist, VideoMemoryCard, VoiceNoteCard, MoodChip, AddSheet, ...)
  theme/             colors.ts, typography.ts, fonts.ts, journalFontStore.ts (per-font baselineOffset), moodPalette.ts, heatmapPalette.ts, shadows.ts, motion.ts
  platform/          Wrapped native APIs (localDb/, ocr/, localAi/, deviceCapabilities/, audio/, imagePicker/, imageCompressor/, location/, notifications/, appLock/, secureStore/, crypto/, network/)
  config/            plans.ts (future cloud tier quotas), prompts.ts, interests.ts
  lib/               supabase.ts, storage.ts
supabase/            Deferred backend SQL migrations, Edge Functions, and RLS tests (reserved for Paid Cloud Tier)
docs/                Product, architecture, agent handoff, data model, design tokens, diagrams
```

## Commands
- **Start Metro / Expo**: `npx expo start --localhost --android` (or `npm start`)
- **Typecheck**: `npm run typecheck` (`tsc --noEmit`)
- **Lint**: `npm run lint` (`eslint .`)
- **Tests**: `npm test -- --silent --maxWorkers=2`
- **Standalone Android Tester Release APK**: `cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a` -> outputs `android/app/build/outputs/apk/release/app-release.apk`
  - **CRITICAL:** Never run `npx expo prebuild --clean` blindly without re-verifying `-keep class com.rnllama.**`, `-keep class com.rnmlkit.**`, `-keep class com.rnmlkit.textrecognition.**`, and `-keep class com.google.mlkit.**` inside `android/app/proguard-rules.pro`.

## Non-Negotiable Product & Architecture Rules
1. **Local-First Privacy**: Users can journal fully offline with zero mandatory cloud login or cloud uploads. Do not require Supabase Storage or remote sync for local capture/viewing.
2. **App Media Folder & Zero Gallery Duplication**:
   - In-app camera/mic captures move into `FileSystem.documentDirectory/tapaday_media/{photos,videos,voice,thumbs}/` and remove temp cache files without duplicating to the device Gallery.
   - Gallery attachments link external gallery references (`media_source = 'external_gallery'`, `external_asset_id`) and delete `ImagePicker` cache temps without copying into `tapaday_media/`.
   - Deleting an entry deletes `app_folder` files only; never delete a user's external Gallery file.
3. **Database Boot Integrity**: `runLocalMigrations()` must complete before UI queries execute (`app/_layout.tsx`), and native SQLite errors must never silently split writes to RAM `InMemoryDatabase`.
4. **On-Device AI Thermal & OOM Safety**: Never bypass per-model RAM gates or remove post-inference `unloadActiveModel()` cooldown without benchmarking on low/mid-end Android phones (`<= 6 GB` RAM). If device RAM is unknown, keep local SLM inference disabled and use the deterministic fallback.
5. **Theme Token Discipline**: Zero raw hex strings outside `src/theme/`. Preserve light & dark mode contrast (`>= 4.5:1`), 200% text scaling compatibility, and non-bold weights on handwriting fonts (`ShadowsIntoLight_400Regular`, `IndieFlower_400Regular`, `DawningofaNewDay_400Regular`).
6. **No Secrets / No Flutter**: Never commit Supabase service role keys or secrets.
7. **Local-Only Target (2026-12-08 brief)**: Do not add backend calls, implicit network requests, cloud/auth features, or analytics SDKs. The only permitted outbound transfer is content the user explicitly chooses in the OS share sheet. Existing Supabase, model-download, geocoding, and external-map code is a documented gap, not permission to add more network behavior.
8. **Feature Gates (2026-12-08 brief)**: New optional features must be represented in `src/config/features.ts` with `free | plus` entitlement metadata. Do not implement billing. Add only entitlement interfaces/permissive local gates as needed; leave `SyncProvider` and `SharingProvider` as interfaces, and do not build sync or shared-memory features.

## Definition of Done
1. `npm run typecheck`, `npm run lint`, and `npm test -- --silent --maxWorkers=2` pass with zero errors/warnings.
2. All local UI & persistence flows work offline (`CLOUD_SYNC_IMPLEMENTED = false`).
3. New or changed non-trivial behaviors have unit/component tests.
4. Relevant documentation (`docs/`, `README.md`, `AGENTS.md`, `docs/AGENT_HANDOFF.md`) matches the codebase, and any unverified real-device hardware behavior is explicitly marked.

## Doc Index
| File | Purpose |
|---|---|
| `docs/AGENT_HANDOFF.md` | **Start here for new agents:** current state, verified checks, unverified hardware items & known gaps |
| `docs/AUDIT.md` | Phase 0 route/schema/AI map and measured performance baseline (pending device runs) |
| `docs/AI_AUDIT.md` & `docs/AI_QA.md` | Static AI/OCR findings, reproduction log, and manual/fixture QA plan |
| `docs/NATIVE_REQUIREMENTS.md` | Native module capabilities, fallbacks, and network-capable code paths |
| `docs/CHANGELOG_FEATURES.md` | Existing feature inventory versus proposed product work |
| `docs/ARCHITECTURE.md` | System layers, local-first SQLite + `tapaday_media/`, deferred Paid Cloud Tier |
| `docs/DYNAMIC_JOURNAL_CANVAS.md` | Today mood check-in, `960x1800` pinch canvas, cursive baseline alignment, checklists, inside-video captions |
| `docs/LOCAL_AI_AND_INSIGHTS.md` | Device RAM tiers, ML Kit OCR 2-arg bridge, `ai_context` synthesis, `llama.rn` cooldown & RAG |
| `docs/USER_API_SPEC.md` | Local `User API v1.0` JSON schema + planned external API endpoints |
| `docs/DATA_MODEL.md` | Local SQLite tables (`001`–`007`: `local_memories`, `local_memory_items`, `local_tasks`, `local_habits`, tags, collections, etc.) + Supabase schema |
| `docs/SCREENS.md` | Current Expo Router route inventory, screen behaviors, and planned routes |
| `docs/FLOWS.md` | Onboarding, local-first capture, zero-copy gallery linking, JSON backup export |
| `docs/DESIGN_SYSTEM.md` & `docs/design/DESIGN_TOKENS.md` | Paper Notebook palette, typography, paper elevation, and components |
| `docs/DECISIONS.md` | Architecture decision records (ADRs) |
| `docs/LESSONS.md` | Hard-won debugging lessons & pitfalls |
| `docs/TASKS.md` | Milestone & upgrade log |
| `docs/ROADMAP.md` | User-requested phase plan; phase checkboxes are not implementation claims |
| `docs/diagrams/*.md` | Architecture, ER, navigation, and capture flow diagrams |
