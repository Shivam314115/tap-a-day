# Decisions Log (ADRs)

## Active Decisions
| ID | Decision | Reason |
|---|---|---|
| D1 | React Native + Expo SDK 58 (`0.88.1` / React `19.3.0`, TypeScript strict) | Single codebase Android-first with iOS/Web compatibility |
| D2 | **Local-First Primary Architecture (`tapaday.db` + `tapaday_media/`)** | Eliminates cloud latency/loss issues; memories save instantaneously offline without requiring login |
| D3 | **Zero-Duplication Media Policy (`localMediaManager.ts`)** | In-app captures move into `documentDirectory/tapaday_media/`; gallery attachments reference external gallery assets (`media_source='external_gallery'`) and delete cache temps so neither Gallery nor app folder gets duplicates |
| D4 | **Paid Cloud Sync Tier Deferred (`CLOUD_SYNC_IMPLEMENTED = false`)** | Keep `SyncWorker`, `PhotoUploadQueue`, and `supabase/` schemas intact behind `cloudSyncConfig.ts` for future Plus/Family subscribers without impacting local-first reliability |
| D5 | **Native Video Support (`expo-video` + `expo-video-thumbnails`)** | Enables V1+ video capture, gallery linking, thumbnail generation, and native playback inside `VideoMemoryCard` |
| D6 | **Paper Notebook UI System (`src/theme/`)** | Replaced legacy `#3E7C74` / `Inter` / `Lora` theme with warm paper palette (`#F3F0E6` / `#C81E64` light, `#1C1B19` / `#F279A6` dark), `DM Sans` UI font, and 3 handwriting fonts (`Indie Flower`, `Shadows Into Light`, `Dawning of a New Day`) |
| D7 | **Pen Tool & Settings Font Separation** | Moved default handwriting style picker to Settings (`My Shelf`); replaced Bold/Italic/Heading controls in `Write` with Nib size (`Fine`/`Gel`/`Felt`) + 6 WCAG-verified ink colors, collapsible `MoodChip`s, and scrollable ruled paper (`lineHeight: 28`) |
| D8 | **Zustand + direct SQLite Repositories (no TanStack Query runtime usage)** | Lightweight predictable local state and synchronous offline UX; `@tanstack/react-query` kept unused or removable |
| D9 | **Portable JSON Export (`exportService.ts`)** | Exports full local memories, items, drafts, and media metadata into a clean JSON file via `expo-sharing`, removing temp cache immediately |
| D10 | Native libraries wrapped behind TypeScript interfaces in `src/platform/` | Decouples UI & domain logic from native SDK churn (e.g. Expo SDK 58 `expo-media-library/legacy`, `expo-file-system/legacy`, `expo-audio`, `expo-video`) |
| D11 | App name `"Tap a Day"`, package id `com.tapaday.app` | Standard EAS / Play Store config |
| D12 | Mood & Ink Contrast Verification | All mood fills and notebook ink colors maintain >= 4.5:1 WCAG AA contrast across Light & Dark themes (`contrast.test.ts`) |
