# Navigation map

```mermaid
flowchart TD
  W[Welcome] --> SU[Sign Up] --> INT[Your Interests] --> LOCK[App Lock Setup] --> HOME
  subgraph Tabs["Bottom navigation"]
    HOME[Home]
    CAL[Calendar: Month / Year]
    SRCH[Search and Jump to Date]
    SHARE["Shared (V2): Circles + Invitations"]
    KEEP["Keepsakes (V2/V3): Trips, Books, Capsules"]
  end
  HOME -->|+| ADD[Add Sheet]
  ADD --> WRITE[Write]
  ADD --> PHOTO[Photos]
  ADD --> VOICE[Voice Note]
  ADD --> VIDEO["Video (V3)"]
  ADD --> TAG["Tag People (V2)"]
  WRITE --> DAY[Day Page]
  PHOTO --> DAY
  VOICE --> DAY
  DAY --> PLACE[Place]
  DAY --> STORY[Memory Story]
  CAL --> DAY
  SRCH --> DAY
  HOME --> DAY
  HOME --> SET[Settings]
  SET --> BK[Backup and Export]
  SET --> PRIV["Privacy (V2)"]
  SET --> PLANS["Plans (V3)"]
  SHARE --> INV[Invitation] --> SM[Shared Memory]
  SHARE --> CIR[Circles] --> CP[Circle Prompt]
  KEEP --> TRIP[Trips] --> TL[Trip Timeline]
  KEEP --> BB["Book Builder (V3)"] --> BP[Preview] --> ORD[Order]
  KEEP --> TC["Time Capsule (V3)"] --> TCO[Capsule Opened]
  KEEP --> YIR["Year in Review (V3)"] --> BB
```
