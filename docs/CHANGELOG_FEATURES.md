# Feature Changelog

This log separates features already present in the inspected worktree from proposed work. It is not a release history; dates identify documentation snapshots, not store releases.

## 2026-12-13 — Phase 6: Optimization, Strict Local-Only & UI/UX Fixes

- **SQLite & Background Queue:** Added Migrations `014_search_indexes_and_task_fts` and `015_background_job_queue`, batched `getItemsByMemoryIds`, FTS5 `searchMemories` with `LIMIT`/`OFFSET`, and persistent resumable `BackgroundJobQueue` (`ocr`, `thumbnail`, `transcription`, `color_extraction`, `fts_reindex`).
- **Strict Local-Only Enforcement:** Gated `authStore` & `Linking` behind `cloudAccount=false`, added local `AsyncStorage` persistence in `profileRepository` & `notificationStore`, disabled OS network geocoding and external Maps URLs, replaced remote SLM/Whisper URLs with local `DocumentPicker` file import, and guarded `expo-device` with lazy `require`.
- **UI/UX & Crash Safety:** Fixed header/action clipping and double margins across Today, Write, Day (`DayCanvasView`), Shelf, Calendar, Insights, and Export Studio; added `ErrorBoundary`, `StartupErrorFallback`, `StatusBar` theme sync, `Animated.ValueXY` canvas drag, viewport culling, and `AppState` draft autosave flush.

## 2026-12-08 — Current worktree inventory

- **Existing:** Today mood check-in, reflection prompt, daily local reminder, calendar/year heatmap, journal and scrapbook canvas, draggable media/floating notes, checklists/habit history, photos/videos/voice/place capture, OCR indexing/editing, local search, tags/collections/pinning, Insights/Q&A, optional RAM-gated SLM catalog, app lock, JSON export and metadata restore, Android capture widget.
- **Existing safeguards:** Local SQLite migrations through `013`, app-private media folder, external Gallery references without duplication, deterministic AI fallback, review-before-apply editor suggestions, SLM RAM/thread/context caps and unload behavior.
- **Known current limitations:** On-device voice transcription is capability-gated behind an optional native bridge; strict proof of zero network activity and final device performance targets require physical-device verification in Phase 6.

## 2026-12-08 — Phase 5: Export Studio (Shareable Artifacts & Local A5 PDF)

- **Added SQLite Migration `013_color_cache`:** `local_photo_colors` (`item_id`, `memory_date`, `dominant_color`, `r`, `g`, `b`, `updated_at`) for persisted dominant photo swatch caching.
- **5.1–5.5 Pure-TS Export Engine & Studio UI (`src/features/exports/`, `app/export-studio.tsx`):**
  - **5.1 9:16 Page Card (`cardsDumpReceipt.ts`, `pixelAndPdfCodecs.ts`):** Pure-TS 270x480 PNG renderer supporting optional text privacy blur (`blurText`) and `Plus`-gated watermark toggle via `PaywallGate` + OS share sheet / Gallery save.
  - **5.2 Photo Dump (`cardsDumpReceipt.ts`):** Up to 10-photo captioned 9:16 slide set with editable slide captions and batch Gallery export or Share Sheet export.
  - **5.3 Receipt Day (`cardsDumpReceipt.ts`):** Monospace-styled daily receipt PNG summarizing date, mood, places, tasks, tags, notes, and media counts.
  - **5.4 Year in Colors (`yearColorsAndPdf.ts`):** Dominant color extraction cached in `local_photo_colors` (downscaled 32x32 PNG via `expo-image-manipulator` + deterministic fallback swatch) rendered into a monthly poster PNG.
  - **5.5 A5 Memory Book PDF (`yearColorsAndPdf.ts`, `pixelAndPdfCodecs.ts`):** Offline binary A5 PDF 1.4 generator using `tidyCanvasItems` page summaries and yearly stats recap with zero print-ordering APIs.
- **Navigation links added:** Entry points to `/export-studio` added on `app/day/[date].tsx` and `app/(tabs)/settings.tsx`, documented in `docs/SCREENS.md` and `docs/DECISIONS.md` (D25).

## 2026-12-08 — Phase 4: Capture, Self-Expression, Aesthetic Packs & Decoy Vault

- **Added SQLite Migration `012_capture_and_packs`:** `local_inbox_items` and `local_aesthetic_packs`.
- **4.1–4.2 Share & Screenshot Inbox (`AndroidManifest.xml`, `MainActivity.kt`, `TapADayShareModule`, `app/inbox.tsx`, `src/features/capture/shareAndScreenshotInbox.ts`):** Android `ACTION_SEND` share receiver for text, URLs, and images; zero-network URL host display + Spotify/Pinterest/Instagram/Maps pattern badges + user-editable titles; 24h screenshot scan with local OCR and filing to any date.
- **4.3–4.4 Sound of the Day & Rant Mode (`app/capture-hub.tsx`, `src/features/capture/soundAndRantMode.ts`):** 5-second ambient clip capture + optional random daytime reminder; hold-to-talk / scratchpad Rant Mode with deterministic filler cleanup, 10s burn timer, optional 1-line residue, and zero-logged supportive distress check linking to editable local Support Resources.
- **4.5–4.7 Sticker Cutouts, Freehand Ink Canvas & Aesthetic Packs (`src/features/capture/cutoutsDrawingPaperSound.ts`, `src/theme/aestheticPacks.ts`, `app/write.tsx`):** Capability-checked subject segmentation with private `tapaday_media/stickers/` manual crop fallback; vector SVG ink drawing canvas (Pen sizes, Eraser, Undo/Redo) rendering read-only on `/day/[date]`; 4 bundled packs (`dark_academia`, `y2k`, `coquette`, `minimal_mono`) with `zod`-validated JSON import/export via OS share sheet.
- **4.8 Premium Feel & Hidden Vault Decoy PIN (`src/platform/localDb/index.ts`, `src/features/auth/appLockStore.ts`, `app/settings-detail.tsx`):** Subtle haptics & toggleable muted paper page-turn sound (`isPaperSoundMuted`); iterated salted PIN hashing and isolated `tapaday_decoy.db` empty journal namespace opened on decoy PIN unlock (with explicit security-scope documentation).

## 2026-12-08 — Phase 3: Retention Features (On-Device Rituals, Time Capsules, Patterns & Chapters)

- **Added SQLite Migration `011_retention_features`:** `local_capsules`, `local_chapters`, `local_cringe_proud`, `local_seals`, `local_focus_sessions`, and `local_geofence_regions`.
- **3.1–3.11 Retention Suite (`src/features/retention/`, `app/retention.tsx`, `app/chapters.tsx`, `app/focus.tsx`, `app/write.tsx`, `app/day/[date].tsx`, `app/(tabs)/home.tsx`, `app/insights.tsx`):** Evening **Day Draft**, **Echoes** + Android widget banner + **Related Memories**, **Memory Roulette**, **Time Capsules** (`freeLimit: 1`, honest app-level lock disclosure), **Patterns** (`MIN_PATTERN_SAMPLE = 14`, non-causal wording), **Chapters** (`/chapters`), **Day Templates** + **Focus Session Timer** (`/focus`), **Past-You Letters** (strictly verbatim quoted prior-year sentences), **Cringe or Proud**, **Collectible Seals**, and capability-checked opt-in **Time Map Pings** (geofence region caps: 20 iOS / 100 Android).

## 2026-12-08 — Phase 2: Trust Fixes (Full ZIP Backup, Canvas Day View, Gated Voice Transcription & Shelf Cleanup)

- **2.1 Full ZIP Backup (`zipBackupService.ts`, `app/backup.tsx`):** Portable `.zip` export and restore via `fflate` containing `backup.json`, relative `media/...` entries, SHA-256 `manifest.json`, size estimate, progress reporting, opt-in Gallery copy toggle, relative-path relinking, and JSON-only restore compatibility (free feature).
- **2.2 Read-Only Day Canvas Viewer (`DayCanvasView.tsx`, `app/day/[date].tsx`):** `Page | List` toggle rendering saved spatial positions, sizes, z-order, floating notes, and vector drawings scaled proportionally, plus `tidyCanvasItems` fallback for legacy entries.
- **2.3 On-Device Voice Transcription (`src/platform/voiceAsr/`, `src/features/voice/transcriptionQueue.ts`, `Migration 010_voice_transcripts`):** Capability-gated Whisper Tiny model support, background queue, editable transcripts in `/day/[date]`, and FTS5/RAG indexing.
- **2.4 Shelf & Privacy Cleanup (`app/(tabs)/_layout.tsx`, `app/(tabs)/settings.tsx`, `app/settings-detail.tsx`, `src/components/StreakPill.tsx`, `src/features/memories/streak.ts`):** Renamed `"My Shelf"` tab to `"Shelf"` displaying collections as book volumes, moved settings behind gear icon (`/settings-detail`), replaced streak pill with `"days remembered this year"`, gated cloud account routes behind `cloudAccount=false`, and streamlined onboarding to Lock Setup + Reminder Setup.

## 2026-12-08 — Phase 1: Reliable On-Device AI, FTS5 Retrieval & Feature Flag Foundation

- **Added foundation:** `src/config/features.ts` (`FEATURES`, `EntitlementProvider`), `src/components/PaywallGate.tsx`, interface-only `SyncProvider` and `SharingProvider`, and Migration `009_fts5_and_ai_settings` (`local_memory_fts` FTS5 virtual table + `local_app_settings`).
- **Rebuilt AI & Retrieval:** Deterministic sentence-scored summary, TF-IDF tags, strongest-sentence title, relative-date task extraction (`src/features/aiActions/deterministicAi.ts`), token-budgeted prompt builder + 1-retry JSON schema repair (`promptBudget.ts`), FTS5 + natural-language date-filter Q&A (`ftsIndex.ts`, `ragRetriever.ts`, `summarizerEngine.ts`), timeout/cancel + model integrity verification (`src/platform/localAi/`), single `"Smart features"` toggle, and Settings > Advanced (`/settings-advanced`).

## 2026-12-08 — Phase 0: Audit, Dev Seed & Android Baseline

- **Added:** Deterministic dev seed utility (`src/features/devSeed/seedDataset.ts`), SQLite benchmark runner (`src/features/devSeed/benchmarkRunner.ts`), migration survival tests (`src/features/devSeed/__tests__/seedAndMigration.test.ts`), and `/dev-benchmark` Android measurement screen (`app/dev-benchmark.tsx`).
