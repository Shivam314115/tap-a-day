# Architecture

See `docs/diagrams/01-architecture.md` for the diagram.

## Layers (Client)
1. **Routes & Screens (`app/` + `src/features/*`)**: Expo Router file-based navigation (`app/(tabs)/`, `app/write.tsx`, `app/photos.tsx`, `app/video.tsx`, `app/voice.tsx`, `app/place.tsx`, `app/day/[date].tsx`, `app/story/[date].tsx`, `app/backup.tsx`, `app/year.tsx`). Screens read state from Zustand stores and local repositories.
2. **State & Stores (`zustand`)**: `useAuthStore`, `useAppLockStore`, `useJournalFontStore`, `useNotificationStore`, `ThemeProvider`.
3. **Domain Services & Repositories (`src/features/`)**:
   - `memories/localMemoryRepository.ts`: primary CRUD, heatmap aggregation, and search queries on local SQLite (`tapaday.db`).
   - `media/localMediaManager.ts` & `media/resolveMediaUri.ts`: manages the app-owned `tapaday_media/` folder and non-duplicated external gallery references.
   - `backup/backupService.ts`, `exportService.ts`, `deleteAccountService.ts`: on-device folder breakdown, portable JSON archive export, and full local wipe.
   - `sync/cloudSyncConfig.ts` & `sync/syncWorker.ts`: gated Paid Cloud Sync boundary (`CLOUD_SYNC_IMPLEMENTED = false` in local-first V1).
4. **Platform Wrappers (`src/platform/*`)**: TypeScript interfaces wrapping `expo-sqlite`, `expo-secure-store`, `expo-local-authentication`, `expo-notifications`, `expo-location`, `expo-audio`, `expo-image-picker`, `expo-image-manipulator`, `expo-crypto`, `netinfo`.
5. **Theme (`src/theme/`)**: Paper Notebook tokens (`colors.ts`, `typography.ts`, `fonts.ts`, `journalFontStore.ts`, `moodPalette.ts`, `heatmapPalette.ts`, `shadows.ts`).

## Local-First Storage & Media Architecture
- **SQLite Boot**: `app/_layout.tsx` executes `await runLocalMigrations()` (migrations `001`–`005`) before rendering routes, guaranteeing `tapaday.db` persists memories, items (`text`, `photo`, `video`, `voice`, `place`), drafts, and media metadata across restarts.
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
- **Search**: Queries local SQLite (`localMemoryRepository.searchMemories()`) for keyword, date/year, place, mood, highlight, and media indicators (`has_photo`, `has_video`, `has_voice`).
- **Export**: `exportService.ts` generates a portable JSON archive directly from local SQLite and delivers it via `expo-sharing`, cleaning up temp cache files afterward.
