# TypeScript and React Native style

- `strict: true`. No `any`, no `// @ts-ignore` without a comment explaining why and a TODO in docs/LESSONS.md.
- Function components and hooks only. Follow the rules of hooks.
- No business logic in components. Components render and call hooks; hooks call repositories; repositories talk to Supabase or SQLite.
- Feature-first folders: `src/features/<name>/{components,hooks,repository.ts,types.ts,schemas.ts}`. Shared UI goes in `src/components/`.
- Validate all data crossing a boundary (Supabase rows, Edge Function responses, route params) with zod. Derive types from schemas.
- Name files in camelCase for modules and PascalCase for components. One exported component per file.
- Routes in `app/` stay thin: read params, render a screen from `src/features`.
- Use `FlatList`/`FlashList` for lists. Never map large arrays inside a `ScrollView`.
- Dates: store as ISO `YYYY-MM-DD` for memory dates and ISO timestamps (UTC) for times. Format with date-fns at the edge. A memory date is a calendar date, not an instant; never convert it through timezones.
- No default exports except Expo Router route files.
- Keep functions short. Prefer early returns. Comment the why, not the what.
