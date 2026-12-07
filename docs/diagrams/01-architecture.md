# Architecture

```mermaid
flowchart TB
  subgraph Client["React Native App (Expo SDK 58, Local-First)"]
    UI["Screens: Expo Router (Today, Calendar, Search, My Shelf, Write, Photos, Video, Voice, Place, Day, Story, Backup)"]
    STORE["State Stores (Zustand): auth, lock, journalFont, notifications, theme"]
    MEDIA["localMediaManager + resolveMediaUri (App Folder vs Zero-Copy Gallery Links)"]
    REPO["Repositories (localMemoryRepository, photoUploadRepository, draftRepository, syncQueueRepository)"]
    PLAT["Platform Wrappers (src/platform/*): localDb, imagePicker, imageCompressor, audio, crypto, location, secureStore"]
    SQLITE[("tapaday.db (expo-sqlite, migrated on boot)")]
    FOLDER["FileSystem.documentDirectory/tapaday_media/{photos,videos,voice,thumbs}/"]
    GALLERY["Device Gallery / MediaLibrary (Linked in-place, zero duplicate copy)"]
  end
  subgraph FutureCloud["Deferred Paid Cloud Sync Tier (CLOUD_SYNC_IMPLEMENTED = false)"]
    SYNC["cloudSyncConfig + SyncWorker / PhotoUploadQueue (Disabled in V1 Local-First)"]
    SUPA["Supabase (Optional Auth, Postgres RLS, Private Media Bucket, Edge Functions)"]
  end
  UI --> STORE --> REPO
  UI --> MEDIA
  REPO --> PLAT
  MEDIA --> PLAT
  MEDIA --> FOLDER
  MEDIA -.assetId reference.-> GALLERY
  PLAT --> SQLITE
  REPO -.when Paid Tier enabled.-> SYNC --> SUPA
```
