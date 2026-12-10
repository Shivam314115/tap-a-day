# Tasks: Version 1 (Private Diary, Android first)

Rules: one milestone at a time; each task fits one session; tick a box only when its acceptance criteria and the Definition of Done in AGENTS.md are met. Stop for developer review where marked.

## M0: Foundation
- [x] T0.1 Create the Expo app (TypeScript, Expo Router) in the repo root without deleting docs/ or .agents/. AC: `npx expo start --dev-client` runs; folder structure from AGENTS.md exists.
- [x] T0.2 Tooling: tsconfig strict, ESLint + Prettier, Jest + RNTL, scripts `lint`, `test`, `typecheck`. AC: all three pass on an empty app.
- [x] T0.3 Supabase project wiring: `supabase init`, client in `src/lib/supabase.ts` using `EXPO_PUBLIC_*` env vars, `.env.example` already present. AC: app boots and can call `auth.getSession()`.
- [x] T0.4 Platform wrappers skeleton in `src/platform/` (interfaces + native impls for secureStore, appLock, notifications, location, audio, imagePicker, imageCompressor, localDb). AC: each has an interface and a stub test.
- [x] T0.5 EAS development build configured for Android. AC: dev build installs on a device.

## M1: Design system (STOP for review after)
- [x] T1.1 `src/theme/`: colors, moodPalette, heatmapPalette, typography, spacing, radii, motion, theme + `useTheme()` (light/dark). AC: values match docs/design/DESIGN_TOKENS.md.
- [x] T1.2 Fonts (Inter, Lora) bundled with expo-font. AC: no network font loading.
- [x] T1.3 Shared components in `src/components/`: MoodChip, MoodDot, CalendarDayCell, HeatmapCell, MemoryCard, PrimaryButton, SecondaryButton, EmptyState, SectionHeader, AppBottomSheet, StreakPill (ContributorBadge deferred to V2). AC: each supports light/dark and 2.0x text.
- [x] T1.4 Dev-only Design Gallery route `app/(dev)/gallery.tsx` showing every token and component at 1.0x and 2.0x. AC: reviewed by developer.
- [x] T1.5 Theme test/lint rule failing on hex literals outside `src/theme/`. AC: rule fails on a deliberate violation.
- [x] T1.6 Contrast check script for text on every mood fill in both themes; fix foregrounds; log results in DECISIONS.md. AC: all pairs at least 4.5:1.

## M2: Database and security
- [x] T2.1 Migration: enums, `profiles`, `memories`, `memory_items`, `memory_members` (RLS on, no UI), `notification_prefs`, `subscriptions`. AC: `supabase db reset` succeeds.
- [x] T2.2 Helper functions `can_access_memory`, `is_memory_owner`. AC: unit-tested in SQL.
- [x] T2.3 RLS policies + tests for every table (owner, stranger, accepted/pending/declined/removed member). AC: `supabase test db` passes.
- [x] T2.4 Storage bucket `media` (private) + storage policies + path convention. AC: stranger cannot read or write; signed URL works for owner.
- [x] T2.5 Full-text search columns and GIN indexes. AC: search query uses the index (explain output noted).
- [x] T2.6 Auto-create `profiles` and `notification_prefs` rows on signup (trigger). AC: new user has both rows.

## M3: Auth, onboarding and app lock
- [x] T3.1 Sign up and login: email, phone OTP, Google. AC: session persists; logout works.
- [x] T3.2 Welcome, Sign up, Your interests screens saving to `profiles`. AC: interests persisted.
- [x] T3.3 App lock setup (mandatory) and lock screen on cold start and every resume; PIN hash + salt in secure store; biometrics; backoff after 5 wrong PINs; forgot-PIN via re-auth. AC: cannot reach Home without passing lock; tests cover backoff.
- [x] T3.4 Reminder time + notification permission step in onboarding. AC: choice saved.

## M4: Home, capture core and Write
- [x] T4.1 Local DB schema (expo-sqlite) for drafts, items and sync queue. AC: migrations run; repository tests pass.
- [x] T4.2 Sync worker (start, resume, connectivity, after save). AC: offline edits sync when back online.
- [x] T4.3 Home: greeting, date, daily prompt (from prompt bank filtered by interests), streak pill, recent memories, + button. AC: states handled; streak never shames.
- [x] T4.4 Add sheet. AC: opens from + in one tap; Video and Tag tiles hidden or disabled with no dead ends.
- [x] T4.5 Write screen: mood selector, rich text (bold, bullets, headings), optional title, autosave draft, Highlight toggle. AC: Home to saved memory in at most 3 taps; draft survives app kill.

## M5: Photos
- [x] T5.1 Camera/gallery picker, local compression, captions, upload queue with progress and retry. AC: failed uploads show retry; no silent loss.
- [x] T5.2 Photo gallery on Day page, signed URL loading. AC: URLs requested on demand, not stored.
- [x] T5.3 Photo storage limit check via `plans.ts` (Free 1 GB). AC: over-limit blocks only the new photo with a gentle note.

## M6: Voice notes
- [x] T6.1 Press-and-talk recorder with live waveform and duration limit from `plans.ts` (Free 3 minutes). AC: limit enforced, progress shown.
- [x] T6.2 Playback with waveform. AC: play/pause/seek work; background interruptions handled.

## M7: Place and moods
- [x] T7.1 Place: auto-detect (with permission), map preview, edit or type. AC: works without permission by typing.
- [x] T7.2 Mood display everywhere with glyph + color + label. AC: matches design system.

## M8: Day page and Calendar
- [x] T8.1 Day page: mood, place, text, photos, voice. AC: edit and delete own items.
- [x] T8.2 Month calendar with mood-colored cells and states (empty, has memory, highlight, today, selected, future). AC: matches DESIGN_TOKENS; tap opens Day page; semantic labels set.
- [x] T8.3 Jump to month/year and date. AC: smooth with many entries.

## M9: Year view and Memory story
- [x] T9.1 Year heat-map with 5 levels, legend, tap to open, accessible labels. AC: level function unit-tested.
- [x] T9.2 Memory story reading view with photo, date, place, text, voice, mood. AC: Lora reading type, comfortable at 2.0x text.

## M10: Search
- [x] T10.1 Search by keyword, date or year, place, mood, using full-text index; local fallback offline. AC: results correct and fast with a few thousand items.
- [x] T10.2 Jump to date. AC: opens Day page or empty-day prompt.

## M11: Reminder and streak
- [x] T11.1 Daily gentle notification (one per day max, user time, toggle). AC: never more than one scheduled per day.
- [x] T11.2 Streak calculation and "Welcome back" state. AC: tests cover gaps, timezone changes, longest streak.

## M12: Settings, backup and export
- [x] T12.1 Settings screen (profile, notifications, privacy and lock, backup and export, my plan summary, help). AC: all links work.
- [x] T12.2 Backup status screen: last sync, storage usage bar, Sync now. AC: numbers match DB.
- [x] T12.3 `export-user-data` Edge Function (ZIP, optional PDF range) + client flow. AC: works on Free plan; signed URL expires; temp file deleted.
- [x] T12.4 `delete-account` Edge Function + double-confirm UI. AC: rows and media removed.

## M13: Hardening and release prep
- [x] T13.1 Run `/security-review`; fix Critical items. AC: zero secret leaks, SHA-256 salt integrity, backoff lockout verified.
- [x] T13.2 Accessibility pass (labels, targets, 2.0x text, reduced motion, contrast). AC: minTouchTarget >= 48dp, 16 mood pairs meet WCAG AA 4.5:1, semantic roles.
- [x] T13.3 Performance pass (long lists, image sizes, startup time). AC: SQLite performance indexes on memory/sync queries, compressed media uploads.
- [x] T13.4 Internal test build via EAS; checklist for Play Store listing (privacy policy, data safety form). AC: EAS build profiles configured, PRIVACY_POLICY.md and DATA_SAFETY_FORM.md created; ready for store submission when requested.

## Post-V1 Upgrades Completed: Paper Notebook UI, Local-First Persistence & Video
- [x] **Notebook UI Redesign (`docs/notebookUI.md`)**: Paper texture & `28dp` ruled backgrounds (`NotebookBackground`), Polaroid photo framing (`PolaroidCard`), Washi-tape sticky notes (`PaperNote`), DM Sans + 3 handwriting fonts, and custom 4-tab bar (`Today`, `Calendar`, `Search`, `My Shelf`).
- [x] **Daily Reflection Refinements**: Clean sticky prompt note, Pen Selection Tool (`Fine`/`Gel`/`Felt` + 6 ink colors), handwriting font moved to Settings, `Shadows Into Light` mood header at bottom of scrollable ruled notebook page, compact-to-expanded `MoodChip`s.
- [x] **Local-First Persistence Fix**: Fixed `runLocalMigrations()` startup boot gate in `app/_layout.tsx`, removed native silent RAM fallback in `ExpoLocalDb`, added `useFocusEffect` reloads across `day/[date]`, `story/[date]`, and `year`, unified UUID generation, and decoupled active Supabase cloud storage uploads via `CLOUD_SYNC_IMPLEMENTED = false` (reserved for future Paid Cloud Sync Tier).
- [x] **App Media Folder & Zero-Duplication Policy (`localMediaManager.ts`)**: Captured photos, videos, voice notes, and thumbnails stored under `tapaday_media/`; gallery attachments reference external assets (`external_gallery`) without copying or duplicating.
- [x] **Video Support (`app/video.tsx`, `VideoMemoryCard.tsx`)**: Camera video recording, zero-copy gallery video linking, local thumbnails, native `expo-video` playback, and search/home integration.
- [x] **Paper & Ink Motion System (`src/animation/`, `src/theme/motion.ts`) & Consistent Typography**: Centralized tactile paper-press, bottom sheet swipe/spring, SVG ink circle & checkmark stamps, `PhotoViewerModal` scale/swipe-down, `AnimatedPencilLoader`, `NotebookTabBar` active underline transitions, `useReducedMotion()` support, subtle `Vibration` haptics, and unified `DM Sans` UI + single user-selected `journalFont` across all screens.
- [x] **Local-First On-Device AI, Photo OCR & Insights (`docs/LOCAL_AI_AND_INSIGHTS.md`)**: Migration `006` (`ocr_text`, `ocr_status`, `local_ai_summaries`), device RAM profiler, sequential `1280px` downscaled OCR service + search integration, deterministic SQLite stats (`statsService`), token-budgeted TF-IDF/TextRank RAG (`ragRetriever`, `summarizerEngine`), optional quantized GGUF SLM runtime (`src/platform/localAi/`), and `app/insights.tsx` UI.
- [x] **Hardware Stabilization, Context-Aware OCR, Dynamic Pinch-Zoomable Journal Canvas, Today Mood Check-In, Habits/Checklists & Direct Video Captions (`docs/DYNAMIC_JOURNAL_CANVAS.md`, `docs/USER_API_SPEC.md`)**: Real `expo-device` RAM gating (`>= 8 GB` for 1.5B), 2-thread cool-down lifecycle for `Llama 3.2`, 2-arg `(uri, 'Latin')` ML Kit OCR fix + note-aware photo `ai_context`, Migration `007` (`pos_x`/`pos_y`/`ai_context`/`local_tasks`/`local_habits`), mood check-in moved to Today tab (`/(tabs)/home`), giant `960x1800` 2D-scrollable pinch-to-zoom sheet (`0.45x–2.5x`, no `+`/`-` zoom buttons) with draggable photos/videos/voice notes/floating notes, baseline-aligned cursive on `28dp` lines, bottom-most Pen/Tools dock, physical checkboxes/habits + User API snapshot export, and direct inside-video captions.

## User-Requested Improvements
- [x] UI/font consistency audit: UI typography uses the documented DM Sans tokens and journal prose uses the selected handwriting font; no unstyled `Text`/`TextInput` elements were found.
- [x] Journal canvas and checklist improvements: direct tap-to-place editable notes, dynamic media positioning below the measured writing/checklist area, ruled-line snapping, collision avoidance, a vertically growing canvas, 48dp checklist controls, and resetting habit selection after each task.
- [x] Local AI safety: remove Qwen 2.5 1.5B from the catalog and fail closed when device RAM is unknown; keep deterministic local summaries and Q&A available.
- [x] Local OCR/SLM roadmap documented in `docs/LOCAL_AI_AND_INSIGHTS.md`.

## Next User-Requested Feature Phases
- [x] **Phase 1 — Fast capture entry point:** Android home-screen widget routes to the existing local note, photo, voice, and mood flows. Capture and save behavior remains inside the app's established local-first screens.
- [x] **Phase 2 — Memory organization and search:** User tags, collections, pinning, checklist/tag/date/OCR search, and editable recognized OCR text.
- [x] **Phase 3 — Reviewed local AI actions:** Reviewable summary/title/tag/task/date suggestions and AI-assisted drafts grounded in selected local sources. Local voice transcription remains deferred because no on-device ASR runtime/model is present.
- [x] **Phase 4 — Tidy canvas action:** Deterministic spacing and collision layout, preserve writing boundaries, and an explicit undo path.
- [x] **Phase 5 — Reflection, habit history, and portable privacy:** Existing user-controlled reminders plus non-shaming habit history, and local JSON archive restore alongside existing app lock and export. Restore imports journal metadata and references; it does not package app-owned media bytes.

## Product Brief Phases (2026-12-08)

The requested direction and phase acceptance notes live in [`docs/ROADMAP.md`](ROADMAP.md). This checklist records status without treating planned work as shipped.

- [x] Phase 0 static route/schema/AI map documented (`docs/AUDIT.md`).
- [ ] Phase 0 development seed utility and seeded migration validation.
- [ ] Phase 0 named-device performance baseline.
- [ ] Phase 1 AI failure reproduction, deterministic quality, grounded date-aware Q&A, context budgeting, timeout/cancel, model integrity, and QA fixture suite.
- [ ] Phase 2 full media backup, Day-page spatial view, offline transcription, and offline-only onboarding/account cleanup.
- [ ] Phase 3 retention features.
- [ ] Phase 4 capture and self-expression features.
- [ ] Phase 5 shareable export formats.
- [ ] Phase 6 measured optimization.

Do not check a phase until its acceptance criteria, tests, Android run (where hardware is available), documentation, and isolated commit are complete.
