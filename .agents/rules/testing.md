# Testing

- **Unit & Integration Tests (`Jest`)**: Test local SQLite migrations (`persistenceBoot.test.ts`), `localMediaManager` (app-folder vs zero-copy gallery linking & safe deletion), repositories, streaks, heatmaps, plan limits, backup/export/wipe services, and gated sync (`syncWorker.test.ts`, `photoUploadQueue.test.ts`).
- **Component & Screen Tests (`React Native Testing Library`)**: Test Home, AddSheet (Write/Photo/Video/Voice/Place), Write (Pen & Ink tool + Moods), Photos, Video, Voice, Place, Day, Story, Search, Calendar, Backup, and Settings (`await render(...)` for React 19 RNTL v14).
- **Theme & Accessibility Guards**: `noHexOutsideTheme.test.ts`, `contrast.test.ts`, `fonts.test.ts`, `accessibilityInvariants.test.ts`, `securityAudit.test.ts`.
- **Database Tests (Future Cloud Tier)**: RLS SQL tests live in `supabase/tests/`.
- Write/update tests alongside every feature or refactor.
