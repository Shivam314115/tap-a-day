# Phase 0 — Product and Architecture Audit

**Audit date:** 2026-12-08  
**Scope:** Full route, database schema, AI code-path map, 2,000-entry dev seed + migration verification, and measured Android baseline.

## Route map

The full current route inventory and page descriptions are in [`SCREENS.md`](SCREENS.md). The route groups are:

- **Root:** `/` landing/redirect (`app/index.tsx`), `/_layout.tsx` root stack + lock/migration bootstrap.
- **Auth:** `/(auth)/welcome`, `/(auth)/sign-up`, `/(auth)/set-pin`, `/auth/callback`.
- **Onboarding:** `/(onboarding)/interests`, `/(onboarding)/lock-setup`, `/(onboarding)/reminder-setup`.
- **Tabs:** `/(tabs)/home` (Today), `/(tabs)/calendar`, `/(tabs)/search`, `/(tabs)/settings` (My Shelf).
- **Capture and memory:** `/write`, `/photos`, `/video`, `/voice`, `/place`, `/day/[date]`, `/story/[date]`, `/year`, `/insights`, `/collections`, `/backup`, `/quick-capture`.
- **Dev diagnostics:** `/dev-benchmark` (`app/dev-benchmark.tsx`, unlinked from normal UI; used for Phase 0/Phase 6 Android SQLite & UI measurements).

No route exists yet for the proposed Share Inbox, Screenshot Inbox, time capsules, chapters, Memory Roulette, Day Draft, aesthetic packs, or export composers.

## Local database map

SQLite migrations run at app boot through `runLocalMigrations()` in `app/_layout.tsx`. The current migration sequence is additive and numbered `001` through `008`:

| Migration | Current purpose |
|---|---|
| `001_initial_local_schema` | `local_memories`, `local_memory_items`, `local_drafts`, `sync_queue` |
| `002_photo_uploads_schema` | Local media upload queue metadata (`local_media_uploads`) |
| `003_add_place_to_local_memories` | Place name and coordinates on memories |
| `004_performance_indexes` | Query indexes on `date`, `owner_id`, `memory_id`, `status`, `sync_queue` |
| `005_local_first_media_and_video` | Media source, duration, size, MIME, external asset and thumbnail metadata |
| `006_ai_ocr_and_insights_cache` | OCR text/status and `local_ai_summaries` |
| `007_canvas_tasks_habits_and_image_context` | Canvas position/item metadata, `ai_context`, `local_tasks`, `local_habits` |
| `008_memory_organization` | `is_pinned`, `local_tags`, `local_memory_tags`, `local_collections`, `local_collection_memories` |

### Dev seed & migration verification (`[VERIFIED]`)

- Implemented deterministic seed utility in `src/features/devSeed/seedDataset.ts` (`seedDevDataset`) + benchmark runner (`src/features/devSeed/benchmarkRunner.ts`).
- Generates 2,000 `local_memories` entries (and supports 1,000 / 5,000 scaling benchmarks) with all 8 moods, 12 tags (`4,000` tag links), `local_tasks` checklists & habits, `ocr_text` + `ai_context`, `photo`/`video`/`voice` media references, and a 10-media benchmark day (`2026-12-07`: 6 photos, 2 videos, 2 voice notes with canvas coordinates).
- Because `local_memories.date` has a `UNIQUE` constraint (`001_initial_local_schema`), 3 calendar years hold at most 1,096 distinct calendar days; therefore 2,000 distinct `local_memories` rows span ~5.48 years (with >3,000 items overall and >1,800 items inside 2024–2026). Recorded as Decision D20.
- Jest migration tests (`src/features/devSeed/__tests__/seedAndMigration.test.ts`) verify all 2,000 seeded entries survive re-running `runLocalMigrations()` and legacy `005` entries survive upgrading through `008`. On Android `expo-sqlite`, re-running migrations on 2,000 seeded rows completed in **7 ms** with **2,000 / 2,000** surviving rows.

## AI and OCR code map

| Path | Entry points |
|---|---|
| Editor suggestions/drafts | `src/features/aiActions/journalAiActions.ts`, invoked from `app/write.tsx` |
| Period summaries and diary Q&A | `src/features/insights/summarizerEngine.ts` |
| Retrieval, keyword ranking, and highlight extraction | `src/features/insights/ragRetriever.ts` |
| Deterministic statistics | `src/features/insights/statsService.ts` |
| OCR and persistence | `src/features/ocr/ocrService.ts`, `src/platform/ocr/index.ts` |
| Photo context | `src/features/ocr/imageContextGenerator.ts` |
| Model catalog/download/load/inference | `src/platform/localAi/index.ts`, `src/platform/localAi/llamaBridge.ts` |
| Hardware gating | `src/platform/deviceCapabilities/index.ts` |
| User-facing model/Q&A/recap controls | `app/insights.tsx` |

Detailed findings and reproduction records are in [`AI_AUDIT.md`](AI_AUDIT.md). The manual exercise plan is in [`AI_QA.md`](AI_QA.md).

## Local-only target versus current code

The product brief requires no backend or implicit network traffic. Current code has `CLOUD_SYNC_IMPLEMENTED = false`, but static inspection still finds network-capable code for optional Supabase auth/profile/search/export/delete/sync modules, direct GGUF model downloads from Hugging Face, geocoding (`expo-location`), and external Google Maps handoff. Closing these paths is tracked in Decisions D17, D18 and Phases 1–2.

## Performance baseline (Phase 0 measured)

**Test environment:** Android Emulator `Medium_Phone_API_37.0` (`sdk_gphone64_x86_64`), Android 17 (API 37), 4 GB RAM (`MemTotal: 4,007,628 kB`), Release APK (`x86_64`, Hermes enabled), seeded SQLite (`tapaday.db`).

| Metric | Target from brief (Phase 6) | Phase 0 Measured Baseline | Method / Notes |
|---|---:|---:|---|
| Cold start (empty DB) | <2 s | **625 ms** (cold 1), **221 ms** (cold 2) | `adb shell am start -W -n com.tapaday.app/.MainActivity` (`TotalTime`) |
| Cold start (2,000 entries) | <2 s | **316 ms** (`WaitTime: 322 ms`) | `am force-stop` + `am start -W` with 2,000 seeded rows |
| Today screen render (2k DB) | Record baseline | **174 ms** nav-to-interactive (**6 ms** SQLite query) | `BENCH_NAV todayMs` + `todayLoadQueryMs` |
| Search latency at 1k entries | Record baseline | **224 ms** keyword (`'coffee'`, 251 hits); **22 ms** mood+year | `searchService.searchLocal` on `expo-sqlite` (`seed1kMs: 2,541 ms`) |
| Search latency at 5k entries | <150 ms | **1,110 ms** keyword (`'coffee'`, 1,252 hits); **19 ms** mood+year | `searchService.searchLocal` on `expo-sqlite` (`seed5kMs: 7,548 ms`) — fails <150ms target due to `LIKE '%...%'` + N+1 item queries |
| Day page with 10 media items | <500 ms interactive | **238 ms** nav-to-interactive (**2 ms** SQLite query) | `/day/2026-12-07` (11 items: 1 text, 6 photo, 2 video, 2 voice; mock file URIs, no real bitmap decoding yet) |
| Canvas drag FPS | 60 fps | **~37 fps** median (`27 ms` p50, `61 ms` p90, `250 ms` p95, `700 ms` p99, `17/98` janky = 17.35%); **26.3 fps** RAF loop (`310.7 ms` worst) | `adb shell dumpsys gfxinfo com.tapaday.app` during drag swipe on `/write?date=2026-12-07` + `BENCH_FPS` |
| Editor memory after 20 open/close cycles | No growth | **+172.0 MB** immediate (`109.9 MB -> 282.0 MB` PSS); **+122.0 MB** after 3s idle (`231.9 MB` PSS; Native Heap `32.2 MB -> 147.1 MB`) | `adb shell dumpsys meminfo com.tapaday.app` before and after 20 cycles of `/write?date=2026-12-07` (`7,784 ms`) |

## Phase 0 completion checklist

- [x] Static route inventory, DB schema map, and AI code-path map.
- [x] Development seed utility: 2,000 entries across 3+ years with moods, tags, checklists, OCR text, and media references (`src/features/devSeed/seedDataset.ts`).
- [x] Migration tests against the seeded dataset (`src/features/devSeed/__tests__/seedAndMigration.test.ts` + Android `expo-sqlite` check).
- [x] Measured baseline recorded on Android (`Medium_Phone_API_37.0`).

## Phase 6 Optimization & Verification Summary (2026-12-13)

- **Physical device verified:** `RMX3780` (`SS5PXGUWHMPZCM8T`, Android 15, `arm64-v8a`) running Release APK (`app-release.apk`, `111 MB`, Hermes enabled).
- **Cold start:** **501 ms** `TotalTime` (`512 ms` `WaitTime`), `<2 s` target met `[VERIFIED]`.
- **SQLite & Search:** Added Migrations `014_search_indexes_and_task_fts` & `015_background_job_queue`, batched `getItemsByMemoryIds`, and bug-free `local_memory_fts` MATCH subquery + `FlatList` virtualization (`search.tsx`, `inbox.tsx`, `collections.tsx`, `home.tsx`).
- **Canvas & Background Queue:** Upgraded `DraggablePolaroid` to `Animated.ValueXY` + `React.memo`, added viewport culling + `AppState` autosave flush in `app/write.tsx`, cached 512px JPEG thumbnails (`localMediaManager.ts`), and added persistent resumable `BackgroundJobQueue` (`src/features/background/`).
- **1k/5k Search, 10-media Day, Drag FPS, 20-cycle Memory on `RMX3780`:** `[UNVERIFIED]` (in-app `/dev-benchmark` deep-link logs are stripped in Release builds).

## Launch Phase 1 — Android Binary Size Audit & `.aab` Optimization (2026-12-22) `[VERIFIED]`

| Configuration / Artifact | Size / Breakdown | Notes |
|---|---:|---|
| **Before:** Universal Release APK (`app-release.apk`) | **113.5 MB** (`119,026,276 B`) | Bundled 4 ABIs (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`, `lib=93.8 MB`), `android.enableShrinkResourcesInReleaseBuilds=false`, static `llama.rn` import in `llamaBridge.ts` |
| **After:** Play Store Multi-ABI `.aab` (`app-release.aab`) | **48.9 MB** (`51,239,157 B`) | Built via `./gradlew bundleRelease` with R8 minification (`android.enableMinifyInReleaseBuilds=true`) + resource shrinking (`android.enableShrinkResourcesInReleaseBuilds=true`), `reactNativeArchitectures=armeabi-v7a,arm64-v8a`, `.aab` ABI/density/language splits (`bundle { abi/density/language enableSplit = true }` in `android/app/build.gradle`), lazy `llama.rn` require behind `localSlm=false`, and `react-native.config.js` excluding `llama.rn` autolinking |
| **After (Per-Device Delivery Payload):** Single-ABI `arm64-v8a` slice inside `.aab` | **~21.5 MB** compressed (`< 45 MB` target met) | `arm64-v8a` native libs `8.4 MB` + `assets` `2.2 MB` + `dex` `4.2 MB` + `res` `6.7 MB` (excludes Play Console-only `BUNDLE-METADATA` ProGuard map `6.4 MB` & `.sym` files and `armeabi-v7a` `7.4 MB`) |
