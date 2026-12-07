# Screens

Primary V1+ screens implemented in `app/` using the Paper Notebook design system and Local-First architecture.

## A. Entry, Auth & Onboarding
| Route | Screen | Key Elements | Nav |
|---|---|---|---|
| `/` | Cover / Index | Auto-opens `/(tabs)/home` if signed in or existing local memories exist; otherwise shows "Tap a Day" cover & "Get Started" | Welcome / Home |
| `/(auth)/welcome` | Welcome | "Start Private Journal (Offline)" (local-first bypass), "Get started", "I already have an account" | Home / Sign up |
| `/(auth)/sign-up` | Sign up / Log in | Email + password toggle + Google OAuth (optional; reserved for future Paid Cloud Sync) | Interests / Home |
| `/(onboarding)/interests` | Interests | 8 topic chips personalizing prompts | App lock |
| `/(onboarding)/lock-setup` | App lock | Optional/configurable 4-digit PIN + biometrics setup | Reminder setup |
| `/(onboarding)/reminder-setup` | Daily reminder | Evening/morning local notification schedule | Home |

## B. Bottom Tab Bar (`app/(tabs)/_layout.tsx`)
4 tabs rendered with the custom `NotebookTabBar`:
1. **Today (`/(tabs)/home`)**: Greeting, date, sticky-note daily prompt (no sparkle icon), gentle streak pill, Recent Pages `MemoryCard` feed (photos + video thumbnails), FAB `+` -> `AddSheet`.
2. **Calendar (`/(tabs)/calendar`)**: Month calendar with mood dots & inline Year Heatmap toggle, selected-day preview card, Jump to Month/Year picker.
3. **Search (`/(tabs)/search`)**: Offline-first keyword, year/date, mood, place, and highlight search with photo/video/voice indicators + Jump to Date.
4. **My Shelf (`/(tabs)/settings`)**: Appearance (Light/Dark/System + Default Journal Handwriting selector: `Indie Flower`, `Shadows Into Light`, `Dawning of a New Day`), Daily Reminder, Security (App Lock PIN), Backup & Export link, **Storage Mode: Local-First** summary, Optional Sign Out, Delete Data & Account.

## C. Capture & Relive Routes
| Route | Purpose | Key Behavior |
|---|---|---|
| `AddSheet` (modal) | Quick capture launcher | 5 active tiles: **Write**, **Photo**, **Video**, **Voice note**, **Place** |
| `/write` | Daily Reflection | Sticky prompt note (quote + dismiss `×`), **Pen Selection Tool** (`Fine`/`Gel`/`Felt` + 6 ink colors), bullet list/quote controls, Highlight toggle in header, scrollable ruled notebook page (`lineHeight: 28`), **"How do you feel today?"** (`ShadowsIntoLight_400Regular`) + compact->expanded `MoodChip`s at bottom |
| `/photos` | Add Photo | Camera capture -> saved exclusively to `tapaday_media/photos/`; Gallery pick -> zero-copy external reference |
| `/video` | Add Video | Record clip (`tapaday_media/videos/` + thumbnail) OR link from gallery (`external_gallery`, zero copy), native `expo-video` preview + caption |
| `/voice` | Voice Note | Tap to record / tap to stop (live waveform + `expo-audio` playback), saved to `tapaday_media/voice/` |
| `/place` | Pin Place | Location detection / manual entry + MapPreview |
| `/day/[date]` | Day Notebook Page | Reloads on focus (`useFocusEffect`); renders scrollable ruled notes, `PolaroidCard` photos, `VideoMemoryCard` videos, `VoiceNoteCard` recordings, `MapPreview`, Highlight toggle, Add More row, item deletion |
| `/story/[date]` | Memory Story | Scrollable ruled editorial reading view (`useFocusEffect`), Share summary, Photo modal, Videos, Voice notes |
| `/year` | Annual Heatmap | Full-screen 5-level activity heatmap (`useFocusEffect`) |
| `/backup` | Backup & Export | On-device `tapaday_media/` folder size & media counts (`Photos`, `Videos`, `Voice`, `Gallery Linked`), Paid Cloud Sync Tier ("Coming Soon"), and JSON archive export |
