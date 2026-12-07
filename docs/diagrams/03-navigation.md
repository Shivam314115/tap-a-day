# Navigation Map

```mermaid
flowchart TD
  IDX["/ (Auto-enter Today if local data or session exists)"] --> W["Welcome (Start Private Journal Offline | Get started | Log in)"]
  W -->|Offline Entry| HOME
  W -->|Optional Auth| SU["Sign Up / Log In"] --> INT["Interests"] --> LOCK["App Lock Setup"] --> REM["Daily Reminder"] --> HOME

  subgraph Tabs["Bottom Notebook Tab Bar"]
    HOME["Today (Home Feed + FAB +)"]
    CAL["Calendar (Month / Inline Year Heatmap)"]
    SRCH["Search & Jump to Date"]
    SHELF["My Shelf (Settings + Handwriting Font)"]
  end

  HOME -->|+| ADD["Add Sheet"]
  ADD --> WRITE["/write (Pen & Ink + Ruled Page + Moods)"]
  ADD --> PHOTO["/photos (Camera -> App Folder | Gallery -> Link)"]
  ADD --> VIDEO["/video (Camera -> App Folder | Gallery -> Link)"]
  ADD --> VOICE["/voice (Audio -> App Folder)"]
  ADD --> PLACE["/place (Location + MapPreview)"]

  WRITE --> DAY["/day/[date] (useFocusEffect)"]
  PHOTO --> DAY
  VIDEO --> DAY
  VOICE --> DAY
  PLACE --> DAY

  CAL --> DAY
  SRCH --> DAY
  HOME --> DAY
  DAY --> STORY["/story/[date] (useFocusEffect)"]
  SHELF --> BK["/backup (On-Device Media Folder + JSON Export + Coming-Soon Cloud Tier)"]
```
