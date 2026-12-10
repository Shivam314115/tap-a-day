# Screens

## Android home-screen capture widget

The optional `Tap a Day · Capture` Android widget opens the existing note, photo, voice, or Today mood flow. It is a local shortcut into the app; the existing capture screens remain responsible for permission prompts, capture review, and saving locally. Add it from the Android launcher's widget picker after installing a native build. Expo Go does not include the native widget.

Primary V1+ screens implemented in `app/` using the Paper Notebook design system and Local-First architecture.

## A. Entry, Auth & Onboarding
| Route | Screen | Key Elements | Nav |
|---|---|---|---|
| `/` | Cover / Index | Auto-opens `/(tabs)/home` if signed in or existing local memories exist; otherwise shows "Tap a Day" cover & "Get Started" | Lock Setup (`cloudAccount=false`) / Home |
| `/(auth)/welcome` | Welcome (`cloudAccount`-gated) | "Start Private Journal" -> Lock Setup; sign-up/login buttons hidden when `cloudAccount=false` | Lock Setup / Home |
| `/(auth)/sign-up` | Sign up / Log in (`cloudAccount`-gated) | Shows local-first notice when `cloudAccount=false`; keeps code intact behind feature flag | Lock Setup / Home |
| `/(auth)/set-pin` | Set or update PIN | Configure local PIN and optional biometric unlock | Settings / Lock flow |
| `/auth/callback` | OAuth callback (`cloudAccount`-gated) | Skips session exchange when `cloudAccount=false` | Home |
| `/(onboarding)/interests` | Interests (Optional in Settings) | 8 topic chips personalizing prompts; reached via Settings (`?from=settings`) | Settings / Home |
| `/(onboarding)/lock-setup` | App lock (Step 1 of 2) | Optional/configurable 4-digit PIN + biometrics setup | Reminder setup |
| `/(onboarding)/reminder-setup` | Daily reminder (Step 2 of 2) | Evening/morning local notification schedule | Home |

## B. Bottom Tab Bar (`app/(tabs)/_layout.tsx`)
4 tabs rendered with the custom `NotebookTabBar`:
1. **Today (`/(tabs)/home`)**: Greeting, date, `"How do you feel today?"` `MoodChip` check-in card (persisting mood directly to today's `local_memories` row), sticky-note daily prompt (no sparkle icon), positive `"N days remembered this year"` pill (zero loss framing), Recent Pages `MemoryCard` feed (photos + video thumbnails), FAB `+` -> `AddSheet`.
2. **Calendar (`/(tabs)/calendar`)**: Month calendar with mood dots & inline Year Heatmap toggle, selected-day preview card, Jump to Month/Year picker.
3. **Search (`/(tabs)/search`)**: Offline-first keyword, year/date, mood, place, and highlight search across typed notes, OCR, voice transcripts, checklist text, and tags, with pinned and collection filters + Jump to Date.
4. **Shelf (`/(tabs)/settings`)**: Renders the annual journal volume + user collections (`local_collections`) as bound **book volumes** on tactile shelves, quick links (`New Volume`, `Backup & Export`, `Insights`), and a top-right **gear icon** opening `/settings-detail`.
   - **`/settings-detail`**: Appearance (Light/Dark/System + Default Journal Handwriting selector), Profile & Display Name, Daily Reminder, Security (App Lock PIN), Personalize Daily Prompts (Interests), Smart features toggle & Advanced (`/settings-advanced`), Backup & Export, Storage Mode: Local-First summary, Delete Data & Account (cloud Sign Out hidden when `cloudAccount=false`).

## C. Capture & Relive Routes
| Route | Purpose | Key Behavior |
|---|---|---|
| `AddSheet` (modal) | Quick capture launcher | 5 active tiles: **Write**, **Photo**, **Video**, **Voice note**, **Place** |
| `/collections` | Collections | Create collections and assign/unassign entries; collection search opens a filtered Search view |
| `/write` | Daily Reflection Canvas | Sticky prompt note (quote + dismiss `×`), **giant OneNote-style 2D scrollable & two-finger pinch-zoomable sheet (`960x1800dp`, `0.45x–2.5x`, no `+`/`-` zoom buttons)**, cursive/handwriting **baseline-aligned lines (`lineHeight: 28`)**, freely draggable Polaroid photos, videos, voice memos & floating **"Write Anywhere"** note blocks, physical **To-Do / Habit Checkboxes**, review-first local AI actions and Draft with AI from selected local sources, explicit Tidy Page + Undo, and bottom-most **Pen · Fine/Gel/Felt + Ink Colors + Media/Video/Voice/Task/Note dock** |
| `/photos` | Add Photo | Camera capture -> saved exclusively to `tapaday_media/photos/`; Gallery pick -> zero-copy external reference + automatic OCR & note-aware `ai_context` generation |
| `/video` | Add Video | Record clip (`tapaday_media/videos/` + thumbnail) OR link from gallery (`external_gallery`, zero copy), **direct handwritten caption input overlaid inside the video preview frame** |
| `/voice` | Voice Note | Tap to record / tap to stop (live waveform + `expo-audio` playback), saved to `tapaday_media/voice/` |
| `/place` | Pin Place | Location detection / manual entry + MapPreview |
| `/day/[date]` | Day Notebook Page | Reloads on focus (`useFocusEffect`); includes **`Page \| List` view toggle** (`DayCanvasView` read-only spatial canvas auto-fit to width with positions, sizes, z-order, floating notes, SVG drawings & automatic Tidy Page fallback for older entries), plus List view with scrollable ruled notes, `PolaroidCard` photos (OCR editing), `VideoMemoryCard` videos, `VoiceNoteCard` recordings (with editable FTS-indexed voice transcripts when supported), `MapPreview`, Highlight toggle, Add More row, item deletion |
| `/story/[date]` | Memory Story | Scrollable ruled editorial reading view (`useFocusEffect`), Share summary, Photo modal, Videos, Voice notes |
| `/year` | Annual Heatmap | Full-screen 5-level activity heatmap (`useFocusEffect`) + header link to Insights |
| `/insights` | Insights & Local AI | Weekly/Monthly/Yearly deterministic SQLite stats, mood & place breakdown, offline AI/TextRank journal recap (`local_ai_summaries`), grounded "Ask My Diary" Q&A (FTS5 + date filters + `"Draft: check against your entries."`), **Patterns** (`minSample=14`, sample sizes shown, non-causal phrasing behind `PaywallGate`), batch Photo OCR indexer, and link to Settings > Advanced for model management |
| `/settings-advanced` | Settings > Advanced | Single "Smart features" toggle, device RAM runtime status, RAM-gated offline GGUF Model Manager (with atomic `.part` download, GGUF integrity verification, and cancel), and capability-gated Whisper Tiny speech model download-with-consent |
| `/backup` | Backup & Export | On-device `tapaday_media/` folder size & media counts (`Photos`, `Videos`, `Voice`, `Gallery Linked`), **Full ZIP Backup** (embedding JSON + private/optional-Gallery media + SHA-256 `manifest.json`, size estimate & progress bar, relative-path relinking on restore), and preserved legacy JSON-only export/restore |
| `/retention` | Rituals & Vault | Evening **Day Draft** opt-in & Keep/Edit/Discard preview, **Memory Roulette** (Any / Photo+Mood weighted), **Past-You Letters** (verbatim prior-year quoted sentences), **Cringe or Proud** (2yr+ candidate & trend), **Time Capsules** list & app-lock disclosure, **Collectible Seals**, and opt-in **Time Map Pings** |
| `/chapters` | Chapters | Semester presets & custom date ranges displaying extractive user-sentence recaps and visited places |
| `/focus` | Focus Timer | Countdown session timer (`15/25/45 min`) + optional photo creating a Today entry stub with duration |
| `/inbox` | Share & Screenshot Inbox | Offline share-sheet queue (`ACTION_SEND` on Android, zero network previews fetched, URL host + Spotify/Pinterest/Instagram/Maps pattern badges, user title editing) + 24h recent screenshot scanner with OCR and date filing |
| `/capture-hub` | Studio · Sound, Rant & Packs | 5-second **Sound of the Day** ambient recorder + random daytime prompt, **Rant Mode** hold-to-talk + deterministic filler cleanup + burn countdown + 1-line residue + non-logged supportive crisis check (`Support Resources`), and **Aesthetic Packs** (4 built-ins + schema-validated `.json` export/import) |
| `/export-studio` | Export Studio | Interactive composer for **9:16 Page Cards** (optional text blur, `Plus`-gated watermark removal), **Photo Dump** (`<= 10` captioned slides), **Receipt Day**, **Year in Colors** (dominant photo color cache + PNG poster), and local **A5 Memory Book PDF** (Tidy Page layout + year-in-review recap, zero print APIs) |

## D. Route inventory and planned screens

The current Expo Router route inventory is the table above plus the root index, auth/onboarding layouts, and tab layout. `/quick-capture` is an Android widget deep-link dispatcher, not a separate capture screen. `/dev-benchmark` is an unlinked dev-only seed and performance measurement harness route. `/collections`, `/insights`, `/year`, `/day/[date]`, `/story/[date]`, `/retention`, `/chapters`, `/focus`, `/inbox`, `/capture-hub`, and `/export-studio` are secondary routes reached from the tabs or related screens.

All features across Phases 1–5 are now present in the route tree cleanly gated by `src/config/features.ts`! See `docs/ROADMAP.md` for optimization benchmarks tracked in Phase 6.

## E. Current-vs-target privacy boundary

The intended product direction is local-only, with network access only after an explicit OS share-sheet action. The current repository still contains Supabase auth/sync/export modules, direct model-download URLs, and platform geocoding/external-map handoffs. `CLOUD_SYNC_IMPLEMENTED = false` gates the primary sync path, but does not by itself prove that every code path is network-free. Audit and close these paths before claiming strict airplane-mode/no-network compliance. See `docs/AUDIT.md` and Decision D17.
