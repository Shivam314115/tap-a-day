# Architecture

See `docs/diagrams/01-architecture.md` for the diagram.

## Layers (Client)
1. **Routes & Screens (`app/` + `src/features/*`)**: Expo Router file-based navigation (`app/(tabs)/`, `app/write.tsx`, `app/photos.tsx`, `app/video.tsx`, `app/voice.tsx`, `app/place.tsx`, `app/day/[date].tsx`, `app/story/[date].tsx`, `app/backup.tsx`, `app/year.tsx`). Screens read state from Zustand stores and local repositories.
2. **State & Stores (`zustand`)**: `useAuthStore`, `useAppLockStore`, `useJournalFontStore`, `useNotificationStore`, `ThemeProvider`.
3. **Domain Services & Repositories (`src/features/`)**:
   - `memories/localMemoryRepository.ts`: primary CRUD, heatmap aggregation, pinned memories, and search queries on local SQLite (`tapaday.db`, including scanned photo `ocr_text`).
   - `organization/organizationRepository.ts`: local user tags and collections attached to memories.
   - `ocr/ocrService.ts` & `ocr/imageContextGenerator.ts`: sequential background/on-demand image OCR with `1280px` downscaling + note-aware contextual photo summary generation (`ai_context`).
   - `tasks/taskRepository.ts`: physical-notebook checklists (`local_tasks`) and habit streak tracking (`local_habits`).
   - `userApi/userApiFormatter.ts`: canonical local JSON snapshot builder (`docs/USER_API_SPEC.md`) preparing structured tasks/habits/memories for future external app integration.
   - `insights/` (`statsService.ts`, `ragRetriever.ts`, `summarizerEngine.ts`): deterministic SQLite statistics, TF-IDF/TextRank context compression, cached period recaps (`local_ai_summaries`), and grounded local Q&A.
   - `media/localMediaManager.ts` & `media/resolveMediaUri.ts`: manages the app-owned `tapaday_media/` folder and non-duplicated external gallery references.
   - `backup/backupService.ts`, `exportService.ts`, `restoreService.ts`, `deleteAccountService.ts`: on-device folder breakdown, JSON metadata export/restore (media bytes are not embedded), and full local wipe.
   - `sync/cloudSyncConfig.ts` & `sync/syncWorker.ts`: gated Paid Cloud Sync boundary (`CLOUD_SYNC_IMPLEMENTED = false` in local-first V1).
4. **Platform Wrappers (`src/platform/*`)**: TypeScript interfaces wrapping `expo-sqlite`, `expo-secure-store`, `expo-local-authentication`, `expo-notifications`, `expo-location`, `expo-audio`, `expo-image-picker`, `expo-image-manipulator`, `expo-crypto`, `netinfo`, plus optional native bridges (`src/platform/ocr/`, `src/platform/localAi/`, `src/platform/deviceCapabilities/`).
5. **Theme (`src/theme/`) & Animation (`src/animation/`)**: Paper Notebook tokens (`colors.ts`, `typography.ts`, `fonts.ts`, `journalFontStore.ts`, `moodPalette.ts`, `heatmapPalette.ts`, `shadows.ts`, `motion.ts`) and reduced-motion-aware Paper & Ink animation primitives.
6. **Android Capture Widget**: `CaptureWidgetProvider` opens app-owned capture routes through the `tapaday://quick-capture` deep link. Capture data continues to be written through the existing local SQLite and `tapaday_media/` flows.

## Local-First Storage, Media & On-Device AI Architecture
- **SQLite Boot**: `app/_layout.tsx` executes `await runLocalMigrations()` (migrations `001`–`008`) before rendering routes, guaranteeing `tapaday.db` persists memories, items (`text`, `photo`, `video`, `voice`, `place`), `ocr_text`, `ai_context`, canvas positions (`pos_x`, `pos_y`), tasks/habits, cached `local_ai_summaries`, drafts, and media metadata across restarts.
- **In-App Capture (`media_source = 'app_folder'`)**:
  - Camera photos (`tapaday_media/photos/`), camera videos (`tapaday_media/videos/`), poster thumbnails (`tapaday_media/thumbs/`), and voice recordings (`tapaday_media/voice/`) are saved inside `FileSystem.documentDirectory/tapaday_media/` with temporary cache files cleaned up and **no duplicate saved to device Gallery**.
- **Gallery Attachments (`media_source = 'external_gallery'`)**:
  - Picked photos/videos resolve persistent gallery references (`MediaLibrary.getAssetInfoAsync(assetId)` / `localUri` / `content://` / `ph://`) and delete temporary `ImagePicker` cache copies immediately so **zero duplicate copies exist in `tapaday_media/` or Gallery**.
  - On item delete, `localMediaManager.deleteLocalMediaItem()` deletes app-owned files only and never deletes user gallery files.

## Deferred Cloud Backend (Paid Cloud Sync Tier)
- `src/features/sync/cloudSyncConfig.ts` disables cloud uploads (`CLOUD_SYNC_IMPLEMENTED = false`) during local-first operation.
- Supabase migrations (`supabase/migrations/`), RLS policies, Edge Functions (`export-user-data`, `delete-account`), and `authRepository.ts` remain in place so subscribers on future Paid Cloud Tiers (`plus` / `family`) can enable cloud backup without schema rewrites.

## App Lock, Notifications, Search & Export
- **App Lock**: Optional/configurable PIN (salted SHA-256 in `expo-secure-store`) + biometrics (`expo-local-authentication`) locking on cold start and resume (`RootLayout`).
- **Notifications**: Local daily reminder scheduled via `expo-notifications` (`notificationScheduler.ts`), max one per day.
- **Search**: Queries local SQLite (`localMemoryRepository.searchMemories()`) for typed/OCR text, checklist text, tags, date/year, place, mood, highlight, pin state, collection, and media indicators.
- **Export/Restore**: `exportService.ts` generates a JSON archive from local SQLite and delivers it via `expo-sharing`; `restoreService.ts` validates and merges new dates. Media references are included, but media bytes are not.

## 2026-12-08 Product Brief: Local-only target and phase gaps

The new product brief requires no backend or implicit network calls, a single Smart Features control, bounded/cancellable AI, portable ZIP backup including selected media, a spatial read-only Day canvas, optional offline transcription, and additional retention/capture/export features. These are targets, not current architecture guarantees. Current code still includes remote SLM download URLs and optional Supabase/geocoding/external-map paths. See `docs/AUDIT.md`, `docs/AI_AUDIT.md`, `docs/NATIVE_REQUIREMENTS.md`, and `docs/ROADMAP.md` before changing those boundaries. `SyncProvider` and `SharingProvider` do not currently exist; the brief requests interfaces only if/when introduced.
