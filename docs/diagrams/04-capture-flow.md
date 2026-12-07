# Capture Flow (Local-First & Zero Duplication)

```mermaid
flowchart LR
  A["Tap + on Today or Add button on Day"] --> B["Add Sheet"]
  B --> C{"Choose media / entry type"}
  C -->|Write| D["Pen tip & Ink color + Ruled Lines + Mood at bottom (autosaves draft)"]
  C -->|Photo Camera| E1["Compress & move to tapaday_media/photos/ (delete cache, never save to Gallery)"]
  C -->|Photo Gallery| E2["Resolve MediaLibrary assetId URI + delete picker cache (media_source='external_gallery', zero copy)"]
  C -->|Video Camera| V1["Move clip to tapaday_media/videos/ + poster thumb in thumbs/ (delete cache)"]
  C -->|Video Gallery| V2["Resolve MediaLibrary assetId URI + poster thumb in thumbs/ (media_source='external_gallery', zero copy)"]
  C -->|Voice| F["Tap to Record / Stop -> move to tapaday_media/voice/ (audio/mp4)"]
  C -->|Place| P["GPS / Manual Place -> save Place coordinates & label"]

  D --> DB[("SQLite: local_memories + local_memory_items")]
  E1 --> DB
  E2 --> DB
  V1 --> DB
  V2 --> DB
  F --> DB
  P --> DB

  DB --> REFRESH["Day / Story / Home / Calendar reload automatically via useFocusEffect"]
  REFRESH --> STREAK["Update Gentle Streak & Year Heatmap Counts"]
```
