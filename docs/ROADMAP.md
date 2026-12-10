# Tap a Day Roadmap

This roadmap reflects the user brief dated 2026-12-08. It is a target plan, not a claim that these phases are implemented. Current implementation evidence and gaps are tracked in `docs/AUDIT.md`, `docs/AI_AUDIT.md`, and `docs/AGENT_HANDOFF.md`.

## Product constraints for planned work

- Keep journal content and processing on-device. No backend, cloud sync, analytics SDK, or implicit network calls. Internet use must be limited to an explicitly requested user action; current model downloads and optional account/geocoding code do not yet meet this target and need audit/removal or a local-only fallback.
- Store new data in additive, versioned SQLite migrations. Preserve existing entries and validate migrations against seeded data.
- AI output remains a draft until the user explicitly applies it.
- Gate optional features in `src/config/features.ts` with `free | plus` entitlement metadata. Billing is out of scope; entitlement checks should currently allow all features.
- Keep `SyncProvider` and `SharingProvider` as interfaces only. Do not implement sync, shared days, accounts, legacy delivery, or print ordering under this brief.
- Preserve accessibility, reduced-motion support, light/dark/system themes, strict TypeScript, local-first behavior, and tested fallbacks.

## Phase 0 — Audit and baseline

- [ ] Map app routes, migrations/data model, native dependencies, and AI code paths.
- [ ] Add a development-only seed utility for 2,000 entries across three years, including moods, tags, checklists, OCR text, and media references.
- [ ] Measure cold start, Today render, Search at 1k/5k entries, Day page with 10 media items, canvas drag FPS, and editor memory after 20 open/close cycles on a named Android device.
- [ ] Record measurements and environment in `docs/AUDIT.md`; do not substitute estimates for measurements.

## Phase 1 — Make AI reliable

- [ ] Audit and reproduce each AI path; record inputs, outputs, and root causes in `docs/AI_AUDIT.md`.
- [ ] Make deterministic summary, title/tag suggestions, and task/date extraction always available. Resolve relative dates against the entry date and local timezone.
- [ ] Ground Q&A in local retrieval, return source dates, and explicitly report when no evidence is found.
- [ ] Keep optional SLM inference capability-gated, context-budgeted, non-blocking, cancellable, time-bounded, and schema-validated with deterministic fallback.
- [ ] Provide one Smart Features control; move model management to Settings > Advanced.
- [ ] Add fixture questions, context-budget tests, and a manual matrix in `docs/AI_QA.md`.

## Phase 2 — Trust fixes

- [ ] Full portable ZIP backup with JSON, app-owned media, hash manifest, integrity validation, progress, size estimate, and restore on another device. Keep JSON-only restore working. Gallery-linked files are included only after user opt-in.
- [ ] Render the saved canvas read-only on the Day page, with Page/List toggle and Tidy Page fallback for older entries.
- [ ] Add optional on-device voice transcription with editable/searchable transcripts and graceful unsupported-device behavior.
- [ ] Hide account routes behind `cloudAccount=false`; reduce onboarding to lock/reminder, move interests to optional Settings; rename tab to Shelf, move settings behind a gear, and replace streak framing with days remembered this year.

## Phase 3 — Retention features (on-device)

- [ ] Optional evening Day Draft with user review/discard.
- [ ] On-this-day Echoes and related-memory suggestions.
- [ ] Memory Roulette.
- [ ] App-level (not cryptographic) time capsules with configurable free limit and local unlock reminder.
- [ ] Cautious mood/habit/tag/weekday/writing-length Patterns with minimum sample size and sample count.
- [ ] Date-range Chapters, templates, and focus-session timer.
- [ ] Past-You Letters made only from exact prior-year quotes.
- [ ] Cringe-or-Proud reflection with local tally and no judgmental language.
- [ ] Collectible seals without loss states or penalties.
- [ ] Optional local geofence reminders within platform limits and only after explicit opt-in.

## Phase 4 — Capture and self-expression

- [ ] Local share-sheet inbox for text, URLs, and images, with no link previews or network fetches.
- [ ] Optional screenshot inbox with OCR and filing flow.
- [ ] Optional five-second Sound of the Day.
- [ ] Rant mode with on-device transcription, deterministic cleanup, optional timed deletion, and a private supportive resources flow.
- [ ] Sticker cutouts with native segmentation or manual crop fallback.
- [ ] Freehand finger/stylus drawing stored as vector paths and rendered on Day pages.
- [ ] Validated, importable aesthetic packs.
- [ ] Premium tactile touches, reduced-motion aware, and decoy journal namespace with documented security limits.

## Phase 5 — Shareable exports

- [ ] 9:16 Page Cards with optional text blur and entitlement-controlled watermark.
- [ ] Photo Dump composer (up to 10 slides).
- [ ] Receipt Day export template.
- [ ] Year in Colors poster from cached on-device image color extraction.
- [ ] Locally generated A5 Memory Book PDF; no print ordering integration.

## Phase 6 — Optimization

- [ ] Compare performance with Phase 0 baseline; track cold start, 5k Search, 10-media Day page, canvas drag, and editor memory targets.
- [ ] Audit SQLite WAL/indexes/FTS5/pagination, list virtualization, cached thumbnails, visible-only canvas rendering, re-render counts, and heavy-job queues.
- [ ] Audit startup/bundle/Hermes, crash-safe autosave/recovery, error boundaries, and console warnings.
- [ ] Targets on a named mid-range Android device: cold start <2s, Search <150ms at 5k entries, 10-media Day page interactive <500ms, 60fps canvas drag, no editor memory growth after 20 open/close cycles. Record misses and conditions.

## Phase completion protocol

For each phase, read target code before editing, implement only that phase, run typecheck/lint/full tests, run the app on Android when available, update `docs/CHANGELOG_FEATURES.md` and relevant technical docs, and commit only the phase's intended changes. If hardware is unavailable, record that as unverified rather than claiming completion. Do not stage unrelated pre-existing worktree changes.
