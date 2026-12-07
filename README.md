# Tap a Day

> *Tap a day. Relive it.* — A private, local-first personal notebook & memory calendar.

## Overview

**Tap a Day** stores your daily reflections, mood check-ins, places, photos, videos, and voice notes directly on your device in a tactile paper-notebook UI:

- **Local-First Persistence (`expo-sqlite` + App Media Folder)**:
  - Journal entries, moods, places, drafts, and item metadata persist in local SQLite (`tapaday.db` — initialized at boot via `runLocalMigrations()`).
  - **In-app captures** (camera photos, camera videos, voice recordings) are saved inside the app's private `tapaday_media/{photos,videos,voice,thumbs}/` directory (`FileSystem.documentDirectory`) and never duplicated to the device gallery.
  - **Gallery / local-storage attachments** resolve persistent external gallery references (`expo-media-library` `assetId` / `localUri`) and clean up temporary `ImagePicker` cache copies so there is **zero duplication** between the device gallery and `tapaday_media/`.
  - **Future Paid Cloud Sync Tier**: Supabase cloud storage & multi-device sync (`SyncWorker` / `PhotoUploadQueue`) are intentionally decoupled (`CLOUD_SYNC_IMPLEMENTED = false` in `src/features/sync/cloudSyncConfig.ts`) and reserved for an upcoming paid tier.
- **Tactile Paper Notebook UI**:
  - Scrollable `28dp` ruled notebook pages, collapsible Pen Selection Tool (`Fine` / `Gel` / `Felt` + 6 ink colors), configurable handwriting fonts (`Indie Flower`, `Shadows Into Light`, `Dawning of a New Day`), Polaroid photo prints, native `expo-video` cards, and `expo-audio` voice note players.

## Requirements & Setup

- **Node.js `>= 22.13.0`** (Expo SDK 58 Metro requires `Promise.withResolvers`; run `fnm use 22` / `nvm use 22` if an older Node is on `PATH`).
- **Expo SDK `~58.1.1`**, React `19.3.0`, React Native `0.88.1`.

### Run Locally

```bash
cd /home/shivam/memApp/tap-a-day
npm install

# Over USB with adb reverse (works even when phone is on mobile data):
npx expo start --localhost --android

# Or over shared Wi-Fi LAN:
npx expo start --android
```

### Verification Commands

```bash
npm run typecheck    # tsc --noEmit
npm run lint         # eslint .
npm test             # Jest + React Native Testing Library (52 suites)
```

See [AGENTS.md](./AGENTS.md) and [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for architecture details and workspace conventions.
