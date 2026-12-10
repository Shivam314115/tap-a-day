# Tap a Day

> *Tap a day. Relive it.* — A private, local-first personal notebook, scrapbook & memory calendar.

## Overview

**Tap a Day** stores your daily reflections, mood check-ins, physical checklists & habit streaks, places, photos, videos, voice notes, and offline AI insights directly on your device in a tactile paper-notebook UI:

- **Local-First Persistence (`expo-sqlite` + App Media Folder)**:
  - Journal entries, moods, places, canvas coordinates (`pos_x`, `pos_y`), checklists (`local_tasks`), habit streaks (`local_habits`), photo OCR + image context (`ocr_text`, `ai_context`), drafts, and cached AI summaries persist in local SQLite (`tapaday.db` — initialized at boot via `runLocalMigrations()` migrations `001`–`008`).
  - **In-app captures** (camera photos, camera videos, voice recordings) are saved inside the app's private `tapaday_media/{photos,videos,voice,thumbs}/` directory (`FileSystem.documentDirectory`) and never duplicated to the device gallery.
  - **Gallery / local-storage attachments** resolve persistent external gallery references (`expo-media-library` `assetId` / `localUri`) and clean up temporary `ImagePicker` cache copies so there is **zero duplication** between the device gallery and `tapaday_media/`.
  - **Future Paid Cloud Sync Tier**: Supabase cloud storage & multi-device sync (`SyncWorker` / `PhotoUploadQueue`) are intentionally decoupled (`CLOUD_SYNC_IMPLEMENTED = false` in `src/features/sync/cloudSyncConfig.ts`) and reserved for an upcoming paid tier.
- **Today Check-In & Giant OneNote-Style Paper Canvas**:
  - **Today Tab (`/(tabs)/home`)**: Hosts `"How do you feel today?"` mood check-in (`MoodChip`s persisted straight to `local_memories`), sticky-note reflection prompt, streak pill, and recent memory cards.
  - **Journal Canvas (`/write`)**: Spacious `960 x 1800 dp` 2D-scrollable paper sheet with pure two-finger **pinch-to-zoom (`0.45x–2.5x`, no `+`/`-` buttons)**, cursor/baseline-aligned handwriting (`Indie Flower`, `Shadows Into Light`, `Dawning of a New Day` cursive synced to `28dp` ruled lines), collapsible Pen Selection Tool (`Fine` / `Gel` / `Felt` + 6 ink colors), physical to-do checkboxes/habits, and freely draggable Polaroids, videos, voice memos, and floating `"Write Anywhere"` ink notes.
- **Search, Organization & Review-First Writing:** Local search includes typed/checklist/tag/OCR text; tags, collections, and pinned memories are stored locally. Editor AI actions can suggest summaries, titles/tags, tasks/dates, and drafts for explicit review and application.
- **Private On-Device OCR, Note-Aware Image Context, AI Insights & User API Snapshot**:
  - Offline ML Kit OCR (`@react-native-ml-kit/text-recognition`) combined with same-day written notes builds searchable photo context (`ai_context`).
  - Deterministic SQLite analytics, TF-IDF/TextRank Q&A/summaries (`0 MB` overhead), optional per-model RAM-gated quantized GGUF models (`llama.rn`, 2-thread thermal cap + auto-unload), habit tracking streaks, and canonical **User API v1.0** JSON snapshot preview.

## Requirements & Setup

- **Node.js `>= 22.13.0`** (Expo SDK 58 Metro requires `Promise.withResolvers`; project uses `v22.23.3` via `fnm`).
- **Expo SDK `~58.1.1`**, React `19.3.0`, React Native `0.88.1`.
- **Android SDK + NDK** (`ANDROID_HOME=/home/shivam/Android/Sdk`) for standalone native APK builds.

### Run Locally & Build Tester APK

```bash
cd /home/shivam/memApp/tap-a-day
npm install

# Over USB with adb reverse:
npx expo start --localhost --android

# Build standalone arm64-v8a tester Release APK:
cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
# Output: android/app/build/outputs/apk/release/app-release.apk
```

### Verification Commands

```bash
npm run typecheck    # tsc --noEmit
npm run lint         # eslint .
npm test -- --silent --maxWorkers=2  # Jest + React Native Testing Library
```

See [AGENTS.md](./AGENTS.md), [docs/AGENT_HANDOFF.md](./docs/AGENT_HANDOFF.md), and [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for full architecture details, open gaps, and workspace conventions.

## Product Direction and Audit Notes

The current feature inventory is in [docs/SCREENS.md](./docs/SCREENS.md). The new local-only product constraints and phase plan are in [docs/ROADMAP.md](./docs/ROADMAP.md). Performance measurements, native requirements, and AI risks are tracked in [docs/AUDIT.md](./docs/AUDIT.md), [docs/NATIVE_REQUIREMENTS.md](./docs/NATIVE_REQUIREMENTS.md), [docs/AI_AUDIT.md](./docs/AI_AUDIT.md), and [docs/AI_QA.md](./docs/AI_QA.md). These documents distinguish existing behavior from planned work; strict no-network compliance and device performance have not been verified.
