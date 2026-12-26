# Feature Changelog

This log separates features already present in the inspected worktree from proposed work. It is not a release history; dates identify documentation snapshots, not store releases.

## 2026-12-26 — Shared Trips Production Relay, UI Polish & Standalone Release
- **SQLite-Backed Ephemeral Relay (`scrapbook-service/app/relay.py`, `fly.toml`, `render.yaml`):** Upgraded `EphemeralRelayStore` to WAL-mode SQLite persistence (`RELAY_DB_PATH`), added live member roster endpoint `GET /v1/relay/groups/{group_id}`, added optional `SCRAPBOOK_API_TOKEN` Bearer verification, and added `scrapbook-service/fly.toml` + root `render.yaml` deployment manifests (`21/21` pytest passing).
- **Mobile Shared Trips Enablement & UI Polish (`src/config/features.ts`, `sharedTripsService.ts`, `app/shared-trips.tsx`, `app/settings-advanced.tsx`):** Enabled `sharedTripCapsules: true` while keeping `onDeviceFaceMatch: false`; added Bearer auth headers, live remote member badges, expiry label, `Leave Trip` action, server settings gear shortcut, and **Test Connection** (`/health`) verification button in Settings > Advanced.

## 2026-12-26 — v2 Multiplayer Phase 5: Tester-Build Isolation Audit
- **Default Release Flags Verified (`src/config/features.ts`):** Confirmed `FEATURES.sharedTripCapsules.enabled === false` (`entitlement: 'free'`) and `FEATURES.onDeviceFaceMatch.enabled === false` (`entitlement: 'plus'`).
- **Isolation Audit Suite (`src/config/__tests__/v2IsolationAudit.test.tsx`):** Added Jest tests verifying zero Shared Trip or Face Match UI elements render on `app/(tabs)/home.tsx`, `app/(tabs)/settings.tsx` (Shelf), or `app/collections.tsx` when disabled, and confirming `BackgroundJobQueue` skips both newly enqueued and pre-existing `'face_match'` jobs without invoking face scanning handlers.

## 2026-12-26 — v2 Multiplayer Phase 4: Opt-In On-Device Face Matching
- **Service & QR Face-ID Exchange (`src/features/faceMatch/faceMatchService.ts`):** Added `tapaday://face?n=<name>&v=<quantized_embedding>` QR generation/parsing (`quantizeEmbedding`, `buildFaceIdQrUri`, `parseFaceIdQrUri`), explicit opt-in consent gating (`hasFaceMatchConsent`, `grantFaceMatchConsent`), on-device photo matching with sealed-capsule exclusion (`scanPhotosForFaceContacts`, default threshold `0.65`), explicit relay send confirmation (`sendMatchedPhotosToTrip`), and 1-tap full wipe (`deleteAllFaceMatchData`).
- **Background Queue & Registration (`src/features/background/backgroundJobQueue.ts`, `src/features/background/registerDefaultJobs.ts`):** Added `'face_match'` background job type strictly gated by `isFeatureEnabled('onDeviceFaceMatch')` at both enqueue and worker execution time so tester builds never run background face scans.
- **Screen & Settings Controls (`app/face-match.tsx`, `app/(tabs)/settings.tsx`, `app/settings-detail.tsx`):** Added Paper & Ink `FaceMatchScreen` (consent card, QR exchange, reviewable photo hit tray with explicit `"Send via Ephemeral Relay"`, and `"Delete All Face-Match Data"`) behind `FEATURES.onDeviceFaceMatch` (`enabled: false` by default), plus Settings `"Delete All Face-Match Data"` button.
- **Tests:** Added unit and screen tests in `src/features/faceMatch/__tests__/faceMatchService.test.tsx`.

## 2026-12-26 — v2 Multiplayer Phase 3: Shared Trip Capsules (QR E2EE Sync & Shared Magazine)

- **On-Device E2EE Crypto (`src/features/sharedTrips/tripCrypto.ts`, `src/features/backup/encryptedZipCrypto.ts`):** Extracted shared 256-bit AES-GCM raw-key encryption/decryption helpers (`encryptBytesWithAes256Key`, `decryptBytesWithAes256Key`) and stored per-group keys strictly in `expo-secure-store` (`tapaday_trip_key_<groupId>`), never writing raw keys to SQLite or relay requests.
- **QR Invite, E2EE Relay Sync & Shared Trip Magazine (`sharedTripsService.ts`, `QrCodeSvg.tsx`, `app/shared-trips.tsx`, `collectionScrapbookService.ts`):** Built pure-JS vector QR rendering (`toqr` + `react-native-svg`), `tapaday://trip?g=...&s=...#k=...` deep-link invite parsing, encrypted upload/download/ACK relay sync saving decrypted photos into `tapaday_media/shared/`, and **Create Shared Trip Magazine** feeding collaborative trip photos into the bespoke magazine pipeline. Gated all UI/deep-link entry points strictly behind `isFeatureEnabled('sharedTripCapsules')`.

## 2026-12-26 — v2 Multiplayer Phase 2: Ephemeral E2EE Relay Backend

- **Zero-Knowledge Relay (`scrapbook-service/app/relay.py`, `rate_limit.py`, `main.py`):** Mounted `/v1/relay` router in FastAPI supporting ephemeral group creation (`/groups`, 7-day hard TTL cap), QR peer join (`/groups/{id}/join`, capped at 20 members), opaque ciphertext uploads (`/groups/{id}/upload`, 10 MB blob cap with IV + auth-tag metadata and zero encryption keys stored), pending queue polling (`/groups/{id}/pending`), octet-stream downloads (`/items/{transfer_id}`), and per-member acknowledgements (`/items/{transfer_id}/ack`) that immediately purge blobs from memory once all recipients ACK. Added an `asyncio` background sweeper loop purging expired groups/items cleanly alongside per-IP rate limiting and expanded `test_relay.py` coverage.

## 2026-12-26 — v2 Multiplayer Phase 1: Feature Flags, Migration 016 & FaceMatch Capability Stub

- **Feature Flags & `__DEV__` Overrides (`src/config/features.ts`, `src/features/billing/revenueCatEntitlements.ts`, `app/settings-advanced.tsx`, `app/_layout.tsx`):** Added `sharedTripCapsules` (`enabled: false`, `entitlement: 'free'`) and `onDeviceFaceMatch` (`enabled: false`, `entitlement: 'plus'`) keeping tester/release builds strictly isolated. Added `__DEV__`-only developer switches persisted in `local_app_settings` (`dev_v2_feature_overrides_v1`) and honored in both `PermissiveEntitlementProvider` and `RevenueCatEntitlementProvider` without mutating static `FEATURES` defaults.
- **SQLite Migration `016_shared_trips_and_face_contacts` (`src/platform/localDb/migrations.ts`):** Added non-destructive tables `local_shared_groups` (`symmetric_key_ref`), `local_shared_group_members`, `local_shared_transfers`, and `local_face_contacts` plus supporting indexes while leaving `001`–`015` untouched.
- **Zero-Bloat Capability Stub (`src/platform/faceMatch/index.ts`, `src/platform/index.ts`, `docs/NATIVE_REQUIREMENTS.md`):** Added `FaceMatchProvider`, pure-TS L2 normalization + cosine similarity helpers, and `NoopFaceMatchProvider` fallback so builds compile cleanly with zero extra native dependencies.

## 2026-12-22 — Bespoke Collection Magazine v2 Pipeline & Mobile Studio (Phases 1–3)

- **Backend Typography, Dedup, Contrast & Vision Upgrades (`scrapbook-service/`):**
  - Bundled 9 offline TrueType fonts (`Playfair Display`, `Lora`, `Indie Flower`, `Space Mono`) into `scrapbook-service/assets/fonts/` (copied in `Dockerfile` and embedded via `data:font/ttf;base64,...` `@font-face` rules compatible with `LocalOnlyURLFetcher`).
  - Added global `used_photo_ids` photo deduplication, exclusive cover `hero_photo_id` reservation (`>= 4` photos), Pillow orientation detection (`infer_photo_orientation`), slot-orientation matching, CSS `object-position` `focal_point` mapping, and `get_readable_ink` WCAG relative-luminance guards.
  - Updated Gemini failover chain to `[GEMINI_MODEL, "gemini-3.5-flash-lite", "gemini-3.8-flash"]`, added 512px in-memory JPEG Vision downscaling (`downscale_image_for_vision`), swatch palette grounding (`dominant_swatches`), and grounded 1-line `photo_captions` generation.
- **Boutique Print Layout & Paper/Ink SVGs (`magazine_composer.py`, `html_sanitizer.py`, `models.py`):**
  - Added `quiet_feature` ("breather") spreads and `pace_spreads` alternation between dense and calm spreads.
  - Added WeasyPrint `@page :first`, `@page :left`, and `@page :right` running `Space Mono` folios (`counter(page)`), optional `print_bleed` (`bleed: 3mm; marks: crop;`), and an auto-appended Back Cover Colophon (`"Made with Tap a Day"`).
  - Hardened `sanitize_and_hydrate_html` (`foreignobject`, `javascript:`, `vbscript:`) while preserving inline SVG `feTurbulence` paper grain (`opacity: 0.04`), serrated inline SVG washi-tape corners, `1px` crisp Polaroid borders, and deterministic `-1.8deg..+1.8deg` rotation.
- **Two-Step Mobile Studio (`main.py`, `collectionScrapbookService.ts`, `ScrapbookStudioModal.tsx`, `collections.tsx`):**
  - Split backend routes into `POST /v1/scrapbook/plan` (editable Art Direction JSON) and `POST /v1/scrapbook/render` (instant compose/render without calling Gemini again), keeping `POST /v1/scrapbook/generate`.
  - Updated client payload assembly to send `width`, `height`, `orientation`, and top 5 collection `dominant_swatches` from `local_photo_colors`.
  - Added 5 1-tap **Vibe Preset Chips** (`Indie Vinyl`, `90s Pixel Zine`, `Minimal Editorial`, `Romantic Keepsake`, `Travel Field Notes`), a 3mm print-bleed toggle, and the **Quick Draft Review Modal** (edit cover headline/subtitle, spread headlines/pull quotes, photo captions, and reorder spreads) respecting Light/Dark mode, `PaperSurface`, `useReducedMotion`, and 44px touch targets.

## 2026-12-22 — Launch Phase 5: Zero-Knowledge AES-GCM ZIP Backups & BYOC Google Drive AppData Scaffolding

- **Client-Side AES-256-GCM Archive Encryption (`src/features/backup/encryptedZipCrypto.ts`, `zipBackupService.ts`, `app/backup.tsx`):** Added optional passphrase-derived PBKDF2-HMAC-SHA256 + AES-256-GCM encryption (`TADENC01` `.zip.enc` envelope) with WebCrypto `crypto.subtle` primary support and a bit-exact pure-TS fallback, seamless encrypted/plain auto-detection on restore, tamper detection, and passphrase inputs on `/backup`.
- **BYOC Provider Interface & Drive AppData Scaffolding (`src/providers/CloudBackupProvider.ts`, `src/features/backup/googleDriveBackupProvider.ts`):** Defined `CloudBackupProvider` and `GoogleDriveAppDataProvider` scoped strictly to Google Drive's hidden `appDataFolder`, enforcing encrypted-only uploads for $0-server-cost zero-knowledge cloud backups.

## 2026-12-22 — Launch & UI/UX Phase 4: Viral Export Polish, Privacy-Safe Telemetry & Value-First Onboarding

- **Export Watermark & Share Loop (`src/features/exports/cardsDumpReceipt.ts`, `yearColorsAndPdf.ts`, `app/export-studio.tsx`):** Free-tier `9:16 Page Card` and `Receipt Day` exports render a clean `"Tap a Day"` footer watermark that disappears automatically for `plus` and `lifetime_local` entitlements (`hasWatermarkFreeEntitlement()`). Added editable pre-filled share captions (`"Remembered in Tap a Day — <date>"`) passed to the OS Share Sheet.
- **Privacy-Safe Diagnostics (`src/features/diagnostics/privacyTelemetry.ts`, `app/_layout.tsx`, `app/settings-detail.tsx`):** Integrated `@sentry/react-native` with `scrubSentryEvent` (`beforeSend`) stripping `user`, `request`, `breadcrumbs`, file URIs, emails, and journal keys, plus an opt-outable switch in Settings and a strict 3-event anonymous funnel logger (`onboarding_completed`, `first_memory_saved`, `export_shared`).
- **Value-First Onboarding (`app/(onboarding)/first-memory.tsx`, `reminder-setup.tsx`, `lock-setup.tsx`, `app/index.tsx`, `app/(auth)/welcome.tsx`, `app/(auth)/sign-up.tsx`):** Reordered onboarding to **Step 1: Write Your First Page** (mood + 1 sentence/photo + `AnimatedSaveStamp` + `"Skip for now"`), **Step 2: Daily Reminder**, **Step 3: Optional PIN/Biometric Lock** (`"Skip Lock for Now"`).

## 2026-12-22 — Launch & UI/UX Phase 3: RevenueCat Entitlements, Themed Paywall, Soft 30-Day Archive Lock & Contrast Polish

- **RevenueCat Billing & Entitlements (`src/config/features.ts`, `src/features/billing/`, `app/_layout.tsx`):** Added `RevenueCatEntitlementProvider` mapping `plus` (all Plus tools + cloud `bespokeCollectionScrapbook`) and `lifetime_local` (all on-device Plus features forever, excluding cloud recurring magazine credits), keeping `PermissiveEntitlementProvider` strictly for `__DEV__` and `EXPO_PUBLIC_BYPASS_PAYWALL=true`.
- **Themed Paywall UI (`src/components/PaywallGate.tsx`, `src/components/PaywallModal.tsx`):** Upgraded `PaywallGate` into a Paper & Ink feature gate and built `PaywallModal` (`Monthly`, `Annual` "Best Value", `Lifetime Local Pass`, `Restore Purchases`, and local-first Privacy Policy & Terms panels, respecting `useReducedMotion` and Light/Dark themes).
- **Soft 30-Day Archive Lock (`src/utils/dateLimits.ts`, `src/components/ArchiveUnlockBanner.tsx`, `app/day/[date].tsx`, `app/write.tsx`, capture routes):** Entries > 30 days old open read-only with an `"Archived"` pill and an `"Unlock to Edit"` confirmation modal that unlocks editing across the current session.
- **Typography & WCAG AA Contrast (`src/theme/journalFontStore.ts`, `src/theme/typography.ts`, `src/theme/colors.ts`, `scripts/checkContrast.ts`):** Set `lora_editorial` as the default body font for readable long-form prose while keeping handwritten defaults on titles, Polaroid captions, and sticky prompts; raised dark `onSurfaceMuted` / `inkMuted` (`#BCB6AA`), dark `notebook.violet` (`#B096E6`), and light `notebook.inkMuted` (`#605D56`) so all theme surfaces pass WCAG AA `>= 4.5:1`.

## 2026-12-22 — Launch & UI/UX Phase 2: Managed Bespoke Scrapbook Service & Mode-Based Editor

- **Managed Bespoke Scrapbook Client (`collectionScrapbookService.ts`, `collections.tsx`, `settings-advanced.tsx`):** Switched default endpoint to `EXPO_PUBLIC_SCRAPBOOK_API_URL`, added 90s timeout/retry UX + clean error notices, removed manual server URL inputs from `app/collections.tsx`, and moved self-hosted/USB overrides into Settings > Advanced (`Developer / Self-Hosted Server`).
- **Backend Production Hardening (`scrapbook-service/`):** Upgraded `Dockerfile` to multi-stage non-root build (WeasyPrint deps, healthcheck), added pure-ASGI 25 MB payload limit (`413`), sliding-window per-IP/token rate limiter (`429`), request timeout (`504`), and expanded `GET /health` dependency checks (`weasyprint`, `google_genai`, `in_memory_only`).
- **Mode-Based Editor & Modular Components (`app/write.tsx`, `src/features/write/components/`):** Extracted `EditorModeSegmentedControl`, `TagChipsInput`, `WriteCompactToolbar`, `ArrangeModeTray`, and `DrawModeTray`; separated `Write | Scrapbook | Draw` modes to lock accidental drags during typing/scrolling and prevent stacked Prompt + AI Spark banners.

## 2026-12-22 — Launch Prep Phase 1: Deterministic Tests, v1 Surface Streamlining, Calm Today/Shelf UX & Android AAB Shrinking

- **Deterministic Tests:** Pinned system clock in `app/__tests__/day-item-delete.test.tsx` (`2026-11-25T12:00:00Z`) with fake timers scoped cleanly so the 30-day lock test never drifts with calendar dates.
- **v1 Feature Flag Streamlining (`src/config/features.ts`):** Disabled `localSlm`, `templatesAndFocus`, `timeMapPings`, `cringeOrProud`, and `memoryRoulette` while keeping SQLite tables/migrations intact and preserving deterministic AI, FTS5 Q&A, OCR, Echoes, Chapters, and Time Capsules. Hid GGUF download UI in `app/settings-advanced.tsx` & updated `app/insights.tsx` and `app/focus.tsx` fallbacks.
- **UI/UX Phase 1 (`home.tsx`, `settings.tsx`, `settings-detail.tsx`):** Removed the 6-button Quick Hub row and standalone Insights banner from Today (`home.tsx`), adding a conditional taped Inbox pill only when pending items exist. Added a tactile 2-column `"Desk & Studio"` grid (`Chapters`, `Insights & Q&A`, `Export Studio`, `Time Capsules`) on Shelf (`settings.tsx`) and moved Backup/Inbox utilities cleanly behind Settings (`/settings-detail`).
- **Android Binary Size Reduction:** Lazy-loaded `llama.rn` behind `localSlm` in `src/platform/localAi/llamaBridge.ts`, excluded `llama.rn` native autolinking in `react-native.config.js`, enabled `android.enableShrinkResourcesInReleaseBuilds=true`, narrowed `reactNativeArchitectures=armeabi-v7a,arm64-v8a`, and enabled `.aab` ABI/density/language splits in `android/app/build.gradle`.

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
