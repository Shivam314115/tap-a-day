# Screens

## Android home-screen capture widget

The optional `Tap a Day · Capture` Android widget opens the existing note, photo, voice, or Today mood flow. It is a local shortcut into the app; the existing capture screens remain responsible for permission prompts, capture review, and saving locally. Add it from the Android launcher's widget picker after installing a native build. Expo Go does not include the native widget.

Primary V1+ screens implemented in `app/` using the Paper Notebook design system and Local-First architecture.

## A. Entry, Auth & Onboarding
| Route | Screen | Key Elements | Nav |
|---|---|---|---|
| `/` | Cover / Index | Auto-opens `/(tabs)/home` if signed in or existing local memories exist; otherwise shows "Tap a Day" cover & "Get Started" | First Memory (`cloudAccount=false`) / Home |
| `/(auth)/welcome` | Welcome (`cloudAccount`-gated) | "Start Private Journal" -> First Memory; sign-up/login buttons hidden when `cloudAccount=false` | First Memory / Home |
| `/(auth)/sign-up` | Sign up / Log in (`cloudAccount`-gated) | Shows local-first notice when `cloudAccount=false`; keeps code intact behind feature flag | First Memory / Home |
| `/(auth)/set-pin` | Set or update PIN | Configure local PIN and optional biometric unlock | Settings / Lock flow |
| `/auth/callback` | OAuth callback (`cloudAccount`-gated) | Skips session exchange when `cloudAccount=false` | Home |
| `/(onboarding)/interests` | Interests (Optional in Settings) | 8 topic chips personalizing prompts; reached via Settings (`?from=settings`) | Settings / Home |
| `/(onboarding)/first-memory` | Write First Page (Step 1 of 3) | Interactive first memory card: mood strip, 1 sentence + optional photo, Save (`AnimatedSaveStamp`) or "Skip for now" | Reminder setup |
| `/(onboarding)/reminder-setup` | Daily reminder (Step 2 of 3) | Evening/morning local notification schedule | App lock setup |
| `/(onboarding)/lock-setup` | App lock (Step 3 of 3) | Optional 4-digit PIN + biometrics protecting the page just started (or "Skip Lock for Now") | Home |

## B. Bottom Tab Bar (`app/(tabs)/_layout.tsx`)
4 tabs rendered with the custom `NotebookTabBar`:
1. **Today (`/(tabs)/home`)**: Calm front-page journal feed: greeting, date, positive `"N days remembered this year"` pill (zero loss framing), conditional taped `"X items in Inbox"` pill (shown only when `local_inbox_items` has pending entries), `"How do you feel today?"` `MoodChip` check-in card, Daily Reflection sticky-note prompt, Echoes (`"On This Day"` in prior years), Recent Pages `MemoryCard` feed, and floating `+` -> `AddSheet`. Quick Hub dashboard rows were removed in Phase 1 UX streamlining.
2. **Calendar (`/(tabs)/calendar`)**: Month calendar with mood dots & inline Year Heatmap toggle, selected-day preview card, Jump to Month/Year picker.
3. **Search (`/(tabs)/search`)**: Offline-first keyword, year/date, mood, place, and highlight search across typed notes, OCR, voice transcripts, checklist text, and tags, with pinned and collection filters + Jump to Date.
4. **Shelf (`/(tabs)/settings`)**: Renders the annual journal volume + user collections (`local_collections`) as bound **book volumes** on tactile shelves, followed by a 2-column **"Desk & Studio"** stationery grid (**Chapters**, **Insights & Q&A**, **Export Studio**, **Time Capsules**), and a top-right **gear icon** opening `/settings-detail`.
   - **`/settings-detail`**: Appearance (Light/Dark/System + Default Journal Handwriting selector), Profile & Display Name, Aesthetic Packs & Ambient Studio, Share & Screenshot Inbox, Daily Reminder, Security (App Lock PIN & Decoy PIN), Personalize Daily Prompts (Interests), **Privacy-Safe Diagnostics** opt-out switch, Smart features toggle & Advanced (`/settings-advanced`), Backup & Export, Storage Mode: Local-First summary, Delete Data & Account (cloud Sign Out hidden when `cloudAccount=false`).

## C. Capture & Relive Routes
| Route | Purpose | Key Behavior |
|---|---|---|
| `AddSheet` (modal) | Quick capture launcher | 5 active tiles: **Write**, **Photo**, **Video**, **Voice note**, **Place** |
| `/collections` | Collections & AI Magazine | Create collections and assign/unassign entries; collection search opens a filtered Search view; **Bespoke AI Magazine** modal (`ScrapbookStudioModal`) adds 5 1-tap Vibe Presets (`Indie Vinyl`, `90s Pixel Zine`, `Minimal Editorial`, `Romantic Keepsake`, `Travel Field Notes`), sends top-5 swatches + photo dimensions/orientations, and runs a Two-Step `/plan` → Quick Draft Review (edit cover headline/subtitle, spread quotes/order, photo captions, toggle 3mm print bleed) → `/render` flow via `EXPO_PUBLIC_SCRAPBOOK_API_URL` |
| `/write` | Daily Reflection Canvas | **3 explicit editor modes (`Write` \| `Scrapbook` \| `Draw`)** via segmented tabs (`EditorModeSegmentedControl`). Defaults to readable `Lora Editorial` for body prose while titles/prompts keep handwritten styling. Entries older than 30 days open read-only with an `"Archived"` pill and **"Unlock to Edit"** confirmation modal (`ArchiveUnlockBanner`). Default `Write` mode locks item dragging and provides a slim toolbar (`[Aa Font/Ink]`, `[B]`, `[I]`, `[+ Media]`, `[Spark]`, `[Star]`) plus tactile `#tag` chips (`TagChipsInput`); `Scrapbook` mode unlocks dragging + `AI Scrapbook`, `Stickers`, `Write Anywhere`, `Tidy Page`, `Related`, and `AI Assist`; `Draw` mode captures single-finger SVG strokes cleanly with `Pen`, `Highlighter`, `Eraser`, Ink Swatches, `Undo`/`Redo`, and `Save Ink` |
| `/photos` | Add Photo | Camera capture -> saved exclusively to `tapaday_media/photos/`; Gallery pick -> zero-copy external reference + automatic OCR & note-aware `ai_context` generation |
| `/video` | Add Video | Record clip (`tapaday_media/videos/` + thumbnail) OR link from gallery (`external_gallery`, zero copy), **direct handwritten caption input overlaid inside the video preview frame** |
| `/voice` | Voice Note | Tap to record / tap to stop (live waveform + `expo-audio` playback), saved to `tapaday_media/voice/` |
| `/place` | Pin Place | Location detection / manual entry + MapPreview |
| `/day/[date]` | Day Notebook Page | Reloads on focus (`useFocusEffect`); includes **`Page \| List` view toggle** (`DayCanvasView` read-only spatial canvas auto-fit to width with positions, sizes, z-order, floating notes, SVG drawings & automatic Tidy Page fallback for older entries), **Soft 30-day Archive Lock** (`"Archived"` pill + explicit `"Unlock to Edit"` confirmation for older pages), plus List view with scrollable ruled notes, `PolaroidCard` photos (OCR editing), `VideoMemoryCard` videos, `VoiceNoteCard` recordings (with editable FTS-indexed voice transcripts when supported), `MapPreview`, Highlight toggle, Add More row, item deletion |
| `/story/[date]` | Memory Story | Scrollable ruled editorial reading view (`useFocusEffect`), Share summary, Photo modal, Videos, Voice notes |
| `/year` | Annual Heatmap | Full-screen 5-level activity heatmap (`useFocusEffect`) + header link to Insights |
| `/insights` | Insights & Local AI | Weekly/Monthly/Yearly deterministic SQLite stats, mood & place breakdown, offline AI/TextRank journal recap (`local_ai_summaries`), grounded "Ask My Diary" Q&A (FTS5 + date filters + `"Draft: check against your entries."`), **Patterns** (`minSample=14`, sample sizes shown, non-causal phrasing behind `PaywallGate`), batch Photo OCR indexer, and link to Settings > Advanced for model management |
| `/settings-advanced` | Settings > Advanced | Single "Smart features" toggle, fast offline deterministic AI/FTS5/OCR engine status (GGUF catalog hidden while `localSlm=false`), capability-gated Whisper Tiny speech model download, and **Developer / Self-Hosted Server** toggle (`http://localhost:8080` USB or custom FastAPI URL/token override) |
| `/backup` | Backup & Export | On-device `tapaday_media/` folder size & media counts (`Photos`, `Videos`, `Voice`, `Gallery Linked`), **Full ZIP Backup** + **Optional Zero-Knowledge Passphrase (AES-256-GCM `.zip.enc`)** (embedding JSON + private/optional-Gallery media + SHA-256 `manifest.json`, size estimate & progress bar, relative-path relinking on restore), **Bring-Your-Own-Cloud (Google Drive Hidden `appDataFolder`)** encrypted status card, and preserved legacy JSON-only export/restore |
| `/retention` | Rituals & Vault | Prominent **Time Capsules** list & app-lock disclosure, Evening **Day Draft** opt-in & Keep/Edit/Discard preview, **Past-You Letters** (verbatim prior-year quoted sentences), and **Collectible Seals** (`memoryRoulette`, `cringeOrProud`, and `timeMapPings` gated behind `enabled: false` flags for v1 launch) |
| `/chapters` | Chapters | Semester presets & custom date ranges displaying extractive user-sentence recaps and visited places |
| `/focus` | Focus Timer (v1 flag-off) | Hidden behind `templatesAndFocus: false` in v1 (preserves non-destructive schema & route fallback) |
| `/inbox` | Share & Screenshot Inbox | Offline share-sheet queue (`ACTION_SEND` on Android, zero network previews fetched, URL host + Spotify/Pinterest/Instagram/Maps pattern badges, user title editing) + 24h recent screenshot scanner with OCR and date filing |
| `/capture-hub` | Studio · Sound, Rant & Packs | 5-second **Sound of the Day** ambient recorder + random daytime prompt, **Rant Mode** hold-to-talk + deterministic filler cleanup + burn countdown + 1-line residue + non-logged supportive crisis check (`Support Resources`), and **Aesthetic Packs** (4 built-ins + schema-validated `.json` export/import) |
| `/export-studio` | Export Studio | Interactive composer for **9:16 Page Cards** (optional text blur, subtle `"Tap a Day"` watermark auto-removed on `plus` or `lifetime_local`, pre-filled share caption), **Photo Dump** (`<= 10` captioned slides), **Receipt Day** (`"Tap a Day"` watermark auto-removed on `plus` or `lifetime_local`), **Year in Colors** (dominant photo color cache + PNG poster), and local **A5 Memory Book PDF** (Tidy Page layout + year-in-review recap, zero print APIs) |
| `/shared-trips` | Shared Trip Capsules | Active via `FEATURES.sharedTripCapsules` (`enabled: true`). Create E2EE trips with vector QR (`tapaday://trip?...#k=...`), join via invite link/QR, see live group member badges, upload/sync AES-256-GCM photos via the auto-deleting relay, leave trips cleanly, and export a **Shared Trip Magazine PDF** |
| `/face-match` | On-Device Face Match (v2 flag-off) | Hidden behind `FEATURES.onDeviceFaceMatch` (`enabled: false` by default). In `__DEV__` when enabled: explicit privacy consent card, Face-ID QR generation & import (`tapaday://face?...`), date-filtered local photo matching (`face_match` background job), selectable hit tray with explicit `"Send via Ephemeral Relay"`, and `"Delete All Face-Match Data"` |

## D. Route inventory and planned screens

The current Expo Router route inventory is the table above plus the root index, auth/onboarding layouts, and tab layout. `/quick-capture` is an Android widget deep-link dispatcher, not a separate capture screen. `/dev-benchmark` is an unlinked dev-only seed and performance measurement harness route. `/collections`, `/insights`, `/year`, `/day/[date]`, `/story/[date]`, `/retention`, `/chapters`, `/focus`, `/inbox`, `/capture-hub`, and `/export-studio` are secondary routes reached from the tabs or related screens.

All features across Phases 1–5 are now present in the route tree cleanly gated by `src/config/features.ts`! See `docs/ROADMAP.md` for optimization benchmarks tracked in Phase 6.

## E. Current-vs-target privacy boundary

The intended product direction is local-only, with network access only after an explicit OS share-sheet action. The current repository still contains Supabase auth/sync/export modules, direct model-download URLs, and platform geocoding/external-map handoffs. `CLOUD_SYNC_IMPLEMENTED = false` gates the primary sync path, but does not by itself prove that every code path is network-free. Audit and close these paths before claiming strict airplane-mode/no-network compliance. See `docs/AUDIT.md` and Decision D17.
