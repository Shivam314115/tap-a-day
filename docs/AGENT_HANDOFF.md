# Agent Handoff & Open Engineering Guide

> **Last Updated:** 2026-12-08
> **Repo Root:** `/home/shivam/memApp/tap-a-day`
> **Node Version Required:** `>= 22.13.0` (`$HOME/.local/share/fnm/node-versions/v22.23.3/installation/bin`)

---

## 1. Current Verified State (What Works Right Now)

The current feature-phase worktree adds local memory organization/search, review-first AI actions and drafts, canvas tidy/undo, habit activity history, JSON restore, and an Android launcher widget for fast capture. The widget deep-links to existing local note, photo, voice, and mood routes.

Last recorded workspace verification (2026-12-07; rerun after the next code change):
- `npm run typecheck` (`tsc --noEmit`): **0 errors** `[VERIFIED]`
- `npm run lint` (`eslint .`): **0 errors, 0 warnings** `[VERIFIED]`
- `npm test -- --silent --maxWorkers=2`: **64 / 64 suites, 324 / 324 tests passing** `[VERIFIED]`
- Release Android APK build (`cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a`): **BUILD SUCCESSFUL** for the current workspace `[VERIFIED]`; physical launcher/widget behavior remains unverified.

### Key Implemented Subsystems
- **Local-First SQLite (`tapaday.db`, Migrations `001`–`008`) & App Media Folder (`tapaday_media/`)**: Works completely offline without mandatory Supabase auth (`CLOUD_SYNC_IMPLEMENTED = false`). Zero gallery duplication for attached photos/videos.
- **Today Tab Mood Check-In (`app/(tabs)/home.tsx`)**: `"How do you feel today?"` + `MoodChip`s live on the Today tab and persist straight to `local_memories`.
- **Giant OneNote-Style 2D Pinch-Zoomable Journal (`app/write.tsx`, `src/components/DraggablePolaroid.tsx`)**:
  - `960 x 1800 dp` 2D-scrollable sheet (`SHEET_BASE_WIDTH` x `SHEET_BASE_HEIGHT`).
  - Pure two-finger pinch-to-zoom (`0.45x–2.5x`, no `+`/`-` zoom buttons).
  - Baseline-aligned handwriting/cursive (`IndieFlower`, `ShadowsIntoLight`, `DawningofaNewDay` cursive via `baselineOffset` in `journalFontStore.ts`) onto `28dp` ruled lines.
  - Bottom-docked `Pen · Fine / Gel / Felt`, 6 ink swatches, bullet/quote formatting, checklist toggle, `+ Photo`, `+ Video`, `+ Voice`, and `+ Floating Ink Note`.
  - Draggable Polaroids, Video clips (`DraggableVideoCard`), Voice memos (`DraggableVoiceCard`), and Floating Notes (`DraggableInkNote`) via shared `useCanvasDrag` hook with `ScrollView` drag locking.
  - Floating notes can be placed by tapping the paper. Photos/videos/voice notes stay below the measured writing and checklist column; positions snap to ruled lines, avoid card collisions, persist locally, and expand the canvas as needed.
- **Checklists, Habit Streaks & Future User API (`taskRepository.ts`, `userApiFormatter.ts`, `NotebookChecklist.tsx`)**: Square ink checkboxes synced to SQLite `local_tasks` & `local_habits`, surfaced on `/write`, `/day/[date]`, and `/insights` (including `User API v1.0` JSON preview & share modal).
  - Habit tags clear after each added task; checklist controls meet 48dp touch targets.
- **Direct Inside-Video Caption (`app/video.tsx`, `VideoMemoryCard.tsx`)**: Handwritten caption `<TextInput>` overlaid directly inside the video preview frame.
- **On-Device OCR, Note-Aware Photo Context & Thermal/RAM-Gated SLMs (`src/platform/ocr/`, `src/features/ocr/`, `src/platform/localAi/`)**:
  - `expo-device` real RAM probe; catalog offers `SmolLM2 360M`, `Qwen 2.5 0.5B`, and `Llama 3.2 1B`. Qwen 2.5 1.5B was removed from the download options.
  - Unknown RAM fails closed for both SLM download and inference; deterministic summaries and answers remain available.
  - `llama.rn` capped to `n_ctx: 1024`, `n_batch: 128`, `n_threads: 2` with mandatory post-inference `unloadActiveModel()` cooldown.
  - ML Kit 2-arg call `TextRecognition.recognize(fileUri, 'Latin')` + `generateImageContext()` combining OCR text, photo caption, and same-day written notes/title/mood/place into `local_memory_items.ai_context`.

---

The 2026-12-08 product brief resets the target to strict local-only operation and proposes six implementation phases. The current code is local-first but not yet proven to meet a no-network requirement: remote model-download URLs, dormant Supabase pathways, geocoding, and external map handoffs remain in the repository. See `docs/ROADMAP.md` and `docs/AUDIT.md`. The new feature backlog must be implemented phase-by-phase; do not treat roadmap entries as shipped.

## 2. What Was NOT Completed / Remains Unverified (Critical For Next Agent)

### Known gaps in the newly requested features
- Voice transcription is not implemented: recording/playback exists, but there is no offline ASR model/runtime. AI draft source selection therefore supports typed notes, OCR, and checklist text only.
- JSON restore merges journal metadata, organization, task data, and stored media references. It does not bundle app-owned photo/video/voice bytes, so moving to a new device does not restore those media files.
- Android launcher widget code compiles with the release build, but launcher placement, deep-link behavior, and physical capture flows still need a real-device check.


### Known gaps in the newly requested features
- Voice transcription is not implemented: recording/playback exists, but there is no offline ASR model/runtime. AI draft source selection therefore supports typed notes, OCR, and checklist text only.
- JSON restore merges journal metadata, organization, task data, and stored media references. It does not bundle app-owned photo/video/voice bytes, so moving to a new device does not restore those media files.
- Android launcher widget code compiles with the release build, but launcher placement, deep-link behavior, and physical capture flows still need a real-device check.


Be completely transparent and test these directly:

1. **Physical Android Hardware Validation of Latest Changes (`[UNVERIFIED]`)**:
   - The USB device during earlier turns showed `adb: device unauthorized`, so none of the newest builds could be installed or exercised live via `adb` here.
   - **You / the user still need to test on physical Android hardware**:
     - Real ML Kit OCR extraction inside the release build (verifying R8/ProGuard `com.rnmlkit.*` keep rules + `file://` temp JPEG handling on real gallery/camera photos + `ai_context` quality).
     - Verify `Llama 3.2 1B` (`n_threads: 2`, auto-unload) stays thermally stable on real hardware and that the remaining model RAM gates match `Device.totalMemory`.
     - Real two-finger pinch-to-zoom ergonomics, 2D `ScrollView` nested pan feel, keyboard overlap while zoomed, and drag responsiveness of Polaroids/videos/voice notes/floating notes on real touch screens.
     - Cursive (`DawningofaNewDay_400Regular`) baseline sitting cleanly ON the `28dp` ruled lines across Android DPI densities.
2. **Spatial Scrapbook Layout on Day Viewer (`app/day/[date].tsx`)**:
   - `app/write.tsx` lets users drag photos, videos, voice memos, and floating notes to custom `(pos_x, pos_y)` coordinates and saves them in SQLite.
   - **Gap:** `app/day/[date].tsx` still renders saved text, photos, videos, and voice notes in a traditional vertical stacked layout rather than rendering their saved spatial canvas layout (with zoom/pan).
3. **True Finger / Stylus Freehand Ink Drawing (`SVG` / `Skia`)**:
   - Users can type in handwriting fonts on ruled lines and drag floating text notes, **but freehand pen/highlighter drawing strokes (like OneNote ink)** do not exist yet.
4. **Visual AI Scene Understanding for Text-Free Photos**:
   - `generateImageContext()` creates rich context whenever a photo has **OCR text**, a **caption**, or **same-day journal notes/title/mood/place**.
   - **Gap:** Pure image-only visual object/scene recognition (e.g., describing a silent sunset photo with zero OCR and zero caption) is not implemented locally, as adding a VLM (`MobileCLIP` / `SmolVLM`) requires careful size/RAM gating.
5. **Pinch Focal Point & Native Worklet Fluidity**:
   - Pinch-to-zoom currently uses JS `Responder` touch events (`useState` + top-left anchored transform scale) rather than native UI-thread `react-native-gesture-handler` (`Gesture.Pinch` + `Gesture.Pan`) + `react-native-reanimated` worklets anchored at the fingers' focal midpoint. Under heavy sheets, upgrading to Reanimated shared values will feel noticeably smoother (note: verify Jest test compatibility since `react-native-gesture-handler` / `reanimated` need clean mocks in `jest.setup.js`).
6. **Live User API Backend / Local HTTP Bridge & Cloud Sync Tier**:
   - `docs/USER_API_SPEC.md` and `buildUserApiSnapshot()` prepare the `v1.0` JSON contract locally, **but live endpoints (`GET /v1/me/...`, personal bearer token auth `tapaday_pat_...`, external webhook/shortcut integration) and Paid Cloud Sync (`CLOUD_SYNC_IMPLEMENTED = true`) are unbuilt**.
7. **Jest `InMemoryDatabase` SQL Fidelity**:
   - `src/platform/localDb/inMemoryDb.ts` does not parse SQL aliases (`FROM local_memories m`) or `EXISTS (...)` subqueries used in `localMemoryRepository.searchMemories()`. Those queries are verified syntactically + indexed in migrations, **but live execution only runs on real Android `expo-sqlite`**. Upgrading the test DB emulator or running an Android instrumentation/Detox smoke test would close this gap.

---

## 3. Rules & Instructions for the Next Agent

1. **Read First (`[VERIFIED]` before editing):** Always read `AGENTS.md`, `docs/LESSONS.md`, and the target files (`StartLine`/`EndLine`) before making changes. Never re-introduce deleted Mood or `+`/`-` zoom bars into `app/write.tsx` unless asked.
2. **Never Cheat Theme / Lint / Tests:**
   - Zero raw hex strings outside `src/theme/`.
   - Never use bold `fontWeight` on `IndieFlower_400Regular`, `ShadowsIntoLight_400Regular`, or `DawningofaNewDay_400Regular`.
   - Always run `cleanup()` before resetting Zustand stores in Jest `afterEach`.
   - Preserve all ProGuard `-keep` rules for `com.rnllama.**` and `com.rnmlkit.**` in `android/app/proguard-rules.pro`.
3. **Run All Checks After Every Change:**
   ```bash
   PATH="$HOME/.local/share/fnm/node-versions/v22.23.3/installation/bin:$PATH" bash -c \
     'cd /home/shivam/memApp/tap-a-day && npm run typecheck && npm run lint && npm test -- --silent --maxWorkers=2'
   ```
4. **Honesty Standard:** Always separate what you verified in code/tests vs what still requires real Android device testing (`[VERIFIED]` vs `[UNVERIFIED]`).
