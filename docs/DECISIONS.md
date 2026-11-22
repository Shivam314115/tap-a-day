# Decisions log (ADRs) and open questions

## Decided
| ID | Decision | Reason |
|---|---|---|
| D1 | Mobile app in React Native + Expo (TypeScript), development builds | Single codebase for Android now, iOS in V3, web reader in V4 |
| D2 | Backend: Supabase (Auth, Postgres + RLS, Storage, Edge Functions) | Relational sharing and roles map cleanly to Postgres RLS |
| D3 | Local storage: expo-sqlite for drafts, queue and cache | Offline capture and fast reads |
| D4 | State: TanStack Query (server) + Zustand (client) | Clear separation of server and UI state |
| D5 | Native libraries wrapped in `src/platform/` | Enables iOS and web later without touching screens |
| D6 | Schema includes `memory_members` from V1, no UI until V2 | Avoids a risky migration when sharing ships |
| D7 | Custom calendar and heat-map components | Full control of mood colors and heat levels |
| D8 | Heat-map uses its own single-hue ramp, separate from mood colors | Avoids confusing mood with density |
| D9 | App lock default: lock immediately on resume | Safest default; configurable delay later |
| D10 | Forgot PIN: re-authenticate with account login, then set new PIN | No server-side PIN storage |
| D11 | App name "Tap a Day", Android package id `com.tapaday.app` | Standard naming convention for EAS / Play Store |
| D12 | Free plan limits in `src/config/plans.ts`: 1GB photo, 180s voice, 60s video, 0 shared | Bounded cost for free tier; easy config changes |
| D13 | Supabase region: `ap-south-1` (Mumbai) | Lowest latency for primary user base |
| D14 | Reminder time consolidated into `notification_prefs.preferred_time` | Eliminate dual-write redundancy across profiles and notification_prefs |
| D15 | Offline forgot-PIN requires network to re-authenticate with Supabase | Prevents local PIN bypass without verified credentials |
| D16 | Static English prompt bank in `src/config/prompts.ts` for V1 | 10-15 prompts per interest without external dependency |
| D17 | Native capability wrappers in `src/platform/` with TypeScript interfaces | Ensures platform independence; screens/repositories import interfaces only |
| D18 | Mood foregrounds adjusted for WCAG AA compliance (>= 4.5:1) | Dark-mode anxious and loved foreground set to #121110 to achieve 5.05:1 and 5.39:1 |
| D19 | GIN indexes for Full-Text Search on memories and memory_items (T2.5) | Index scan verified via EXPLAIN: `Bitmap Index Scan on idx_memories_search` & `idx_memory_items_search` |
| D20 | Hardening & Release Prep: SQLite indexes, zero client secret leakage, WCAG AA touch targets & contrast, privacy policy & data safety forms (M13) | Production readiness and Google Play compliance without immediate store submission |

### Platform Wrappers Architecture Notes (D17)
- **`secureStore`**: Powered by `expo-secure-store` on Android (Keystore) and iOS (Keychain). Fallback: in-memory / session store for test/web.
- **`appLock`**: Powered by `expo-local-authentication` on Android (BiometricPrompt) and iOS (LocalAuthentication). Fallback: PIN entry.
- **`notifications`**: Powered by `expo-notifications` for single daily local scheduling. Fallback: no-op on platforms without notification support.
- **`location`**: Powered by `expo-location` for GPS coordinates and reverse geocoding. Fallback: manual location text entry without requiring permissions.
- **`audio`**: Powered by `expo-audio` for recording voice notes and playback. Fallback: web audio/mock for test environments.
- **`imagePicker`**: Powered by `expo-image-picker` for photo gallery and camera capture. Fallback: standard file picker.
- **`imageCompressor`**: Powered by `expo-image-manipulator` for local compression before queueing upload. Fallback: pass-through with metadata calculation.
- **`localDb`**: Powered by `expo-sqlite` for offline draft storage and cache. Fallback: in-memory mock for tests.

### Mood Contrast Verification Results (T1.6)
| Mood | Theme | Fill | Foreground | Contrast Ratio | WCAG AA Status |
|---|---|---|---|---|---|
| Happy | Light | #F6C453 | #1E1B18 | 10.56:1 | PASS |
| Happy | Dark | #E0AE3C | #121110 | 9.24:1 | PASS |
| Calm | Light | #7CBFCF | #1E1B18 | 8.33:1 | PASS |
| Calm | Dark | #5AA3B4 | #121110 | 6.59:1 | PASS |
| Excited | Light | #F28B5B | #1E1B18 | 7.04:1 | PASS |
| Excited | Dark | #E0703F | #121110 | 5.89:1 | PASS |
| Grateful | Light | #8DC48A | #1E1B18 | 8.48:1 | PASS |
| Grateful | Dark | #6FAE6C | #121110 | 7.14:1 | PASS |
| Tired | Light | #A4A8BC | #1E1B18 | 7.27:1 | PASS |
| Tired | Dark | #868AA0 | #121110 | 5.53:1 | PASS |
| Sad | Light | #6A8CC0 | #1E1B18 | 5.00:1 | PASS |
| Sad | Dark | #5675AB | #FFFFFF | 4.64:1 | PASS |
| Anxious | Light | #AE92CF | #1E1B18 | 6.38:1 | PASS |
| Anxious | Dark | #9577BA | #121110 | 5.05:1 | PASS (Adjusted from #FFFFFF) |
| Loved | Light | #EC7B97 | #1E1B18 | 6.40:1 | PASS |
| Loved | Dark | #D9627F | #121110 | 5.39:1 | PASS (Adjusted from #FFFFFF) |

### Full-Text Search EXPLAIN Verification (T2.5)
```
Bitmap Heap Scan on memories (cost=12.81..18.15 rows=2 width=189)
  Recheck Cond: (search @@ '''beach'''::tsquery)
  -> Bitmap Index Scan on idx_memories_search (cost=0.00..12.81 rows=2 width=0)
       Index Cond: (search @@ '''beach'''::tsquery)

Bitmap Heap Scan on memory_items (cost=12.81..18.15 rows=2 width=212)
  Recheck Cond: (search @@ '''sand'''::tsquery)
  -> Bitmap Index Scan on idx_memory_items_search (cost=0.00..12.81 rows=2 width=0)
       Index Cond: (search @@ '''sand'''::tsquery)
```

## Open questions (developer to decide; agent must not guess)
1. Plus and Family exact limits: photo storage, video length, voice length, Free shared-memory cap.
2. App name and Android package id (the product doc says the name is decided later).
3. Supabase region (consider one close to the user base in India) and backup retention.
4. Payments in V3: store billing rules for digital subscriptions versus a separate gateway for physical books. Verify current Google Play and Apple policy before choosing.
5. Priority order when several notification types compete for the single daily slot (V2).
6. Daily prompt bank: who writes it, how many prompts per interest, and whether it is localized (English/Hindi).
7. Email/SMS provider for phone OTP and cost per user.
8. Whether to add crash reporting; if yes, which tool and how content is scrubbed.
9. Privacy policy and terms: who drafts them, before any public test build.
10. Time zone handling for streaks when a user travels (default: use device local date at time of saving).

## Template for new entries
| ID | Decision | Reason | Date |
