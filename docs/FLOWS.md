# Flows

See `docs/diagrams/` for visual diagrams.

## 1. App Boot & Entry (Local-First)
1. `app/_layout.tsx` awaits bundled font loading **and** `await runLocalMigrations()` before mounting screens, ensuring `tapaday.db` exists and never drops writes into RAM fallback.
2. `app/index.tsx` routes straight to `/(tabs)/home` when signed in **or** when any local memory already exists in SQLite; otherwise Welcome offers **"Start Private Journal (Offline)"** plus optional Sign Up / Log In.
3. If App Lock (`tap_a_day_lock_configured`) is enabled, `LockScreen` guards resume and cold launch.

## 2. Capturing Media & Memories (Zero Duplication)
1. Tap `+` on **Today** (or actions inside **Day**) -> open `AddSheet`: **Write**, **Photo**, **Video**, **Voice note**, **Place**.
2. **Write**: Choose Pen tip & Ink color, write directly on scrollable ruled lines, pick mood at the bottom of the page (`"How do you feel today?"`), autosaves draft locally, saves `local_memories` + `local_memory_items`.
3. **In-App Capture (Camera Photo / Camera Video / Voice)**:
   - Stored exclusively in `FileSystem.documentDirectory/tapaday_media/{photos,videos,voice}/` (plus `thumbs/` for video poster frames).
   - Temporary cache files are cleaned up; **never** saved back into the phone Gallery.
4. **Gallery / Local-Storage Attachment (Photo / Video)**:
   - Resolves persistent gallery URI via `MediaLibrary.getAssetInfoAsync(assetId)` and removes `ImagePicker` cache duplicates.
   - Stored with `media_source = 'external_gallery'` and `external_asset_id` — **zero duplicate copy** inside `tapaday_media/` or Gallery.
5. Returning to `day/[date]`, `story/[date]`, `home`, or `calendar` refreshes automatically via `useFocusEffect`.

## 3. Reliving & Search
- **Today**: Greeting, date, sticky prompt, gentle streak (`calculateStreak`), recent memory cards with photo or video thumbnail covers.
- **Calendar & Year Heatmap**: Mood-colored day cells + 5-level annual density heatmap computed from SQLite `local_memories` & `local_memory_items`.
- **Day & Story**: Interactive notebook views with `PolaroidCard`, `VideoMemoryCard` (`expo-video`), `VoiceNoteCard` (`expo-audio`), and `MapPreview`.
- **Search**: Local SQLite search across title, note text, place, date/year, mood, highlight, and photo/video/voice badges.

## 4. Storage Breakdown, Export & Data Wipe
- **Backup & Export (`app/backup.tsx`)**: Shows on-device disk usage of `tapaday_media/`, linked gallery item count, **"Cloud Sync Tier: Paid Cloud Backup — Coming Soon"** card, and **"Export Journal Backup (JSON)"** via OS share sheet (deletes temp export file after sharing).
- **Delete Account & All Data (`deleteAccountService.ts`)**: Wipes all `local_*` SQLite tables, wipes `tapaday_media/` (leaving external Gallery files untouched!), clears SecureStore App Lock keys, and invokes remote delete only if authenticated.
