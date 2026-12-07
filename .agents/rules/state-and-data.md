# State and Data

- **Primary Source of Truth (Local-First)**: All journal memories, items (`text`, `photo`, `video`, `voice`, `place`), and drafts live in local SQLite (`tapaday.db`) via repositories in `src/features/memories/` and `src/features/drafts/`.
- **App Media Folder & Zero Duplication**:
  - In-app captures move into `FileSystem.documentDirectory/tapaday_media/{photos,videos,voice,thumbs}/` (`media_source = 'app_folder'`).
  - Gallery attachments link external references (`media_source = 'external_gallery'`, `external_asset_id`) and delete temp picker cache copies without creating duplicate copies in `tapaday_media/` or device Gallery.
- **Client State (Zustand)**: `useAuthStore`, `useAppLockStore`, `useJournalFontStore`, `useNotificationStore`, plus `ThemeProvider`.
- **Future Paid Cloud Sync Tier**: Keep `CLOUD_SYNC_IMPLEMENTED = false` (`src/features/sync/cloudSyncConfig.ts`) until paid tier rollout. Do not auto-upload local memories or media to Supabase Storage in V1 local-first mode.
- **Database Boot**: `runLocalMigrations()` must settle in `app/_layout.tsx` before UI reads/writes execute.
