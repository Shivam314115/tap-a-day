# TypeScript and React Native Style

- TypeScript `strict: true` (`npm run typecheck` must exit 0). Avoid `any` in production code paths where domain types exist.
- Use function components and hooks cleanly; satisfy `eslint-config-expo` and `react-hooks` lint rules (`npm run lint` 0 errors).
- Keep domain logic, FileSystem media storage, and SQLite access inside `src/features/*` and `src/platform/*`; keep screens focused on presentation and coordination.
- Use `useFocusEffect` on detail/calendar/home/story screens that must reflect edits after `router.back()`.
- Store calendar dates as `YYYY-MM-DD` strings (device local calendar date, formatted via `date-fns`) and audit timestamps as UTC ISO strings.
- Prefer short single-purpose helpers; reuse shared `resolveMediaDisplayUri` and `localMediaManager`.
