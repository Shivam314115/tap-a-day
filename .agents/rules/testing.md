# Testing

- Unit tests (Jest): repositories (with mocked Supabase client), plan/entitlement helpers, streak calculation, heat-map level calculation, date utilities, zod schemas.
- Component tests (React Native Testing Library): capture flow (Home to Add Sheet to Write to saved), mood selector, calendar cell states, app lock screen.
- Database tests: RLS policy tests in `supabase/tests/` (run with `supabase test db`). Required for every table.
- Streak rule test: a gap never resets to a shaming state; the UI model exposes `current`, `longest` and `isWelcomeBack`.
- Entitlement test: lapsing from Plus to Free never deletes or hides data and only blocks new additions beyond Free limits.
- Theme test: fail if hex color literals appear outside `src/theme/`.
- Do not snapshot-test whole screens. Test behavior.
- Write the test with the feature, not after. A task is not done without its tests.
