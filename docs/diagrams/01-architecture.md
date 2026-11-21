# Architecture

```mermaid
flowchart TB
  subgraph Client["React Native App (Expo, Android first)"]
    UI[Screens: Expo Router]
    HOOKS[Hooks + TanStack Query + Zustand]
    REPO[Repositories]
    PLAT[Platform wrappers: src/platform]
    LOCAL[(expo-sqlite: drafts and cache)]
    SEC[secure-store + local-authentication: PIN/biometric]
    NOTIF[expo-notifications: 1 per day max]
  end
  subgraph Supabase["Supabase"]
    AUTH[Auth: email, phone, Google]
    DB[(Postgres + RLS on every table)]
    STORE[(Storage: private buckets)]
    FN[Edge Functions: export ZIP/PDF, entitlement check, invite links]
    CRON[Scheduled jobs: weekly recap, circle prompt, capsule unlock]
  end
  UI --> HOOKS --> REPO
  REPO --> PLAT
  PLAT --> LOCAL
  PLAT --> SEC
  PLAT --> NOTIF
  REPO -->|JWT| AUTH
  REPO -->|RLS-guarded queries| DB
  REPO -->|signed URLs| STORE
  REPO --> FN
  CRON --> DB
  CRON -->|push trigger| NOTIF
  SEC -.gates app resume.-> UI
```
