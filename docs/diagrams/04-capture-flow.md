# Capture flow

```mermaid
flowchart LR
  A[Tap + on Home or tap a date on Calendar] --> B[Add Sheet]
  B --> C{Choose type}
  C -->|Write| D[Pick mood, type text, optional title]
  C -->|Photo| E[Camera or gallery, compress, caption]
  C -->|Voice| F[Hold to record, waveform, check duration limit]
  D --> G[Autosave draft to expo-sqlite every few seconds]
  E --> G
  F --> G
  G --> H{Online?}
  H -->|Yes| I[Upload media to private bucket, upsert memory + item rows]
  H -->|No| J[Keep in local queue]
  J -->|Connectivity back| I
  I --> K[Day Page updated, calendar cell colored by mood]
  K --> L[Update gentle streak, no reset on gaps]
  F -->|Over free limit| M[Gentle upgrade note, existing data untouched]
```
