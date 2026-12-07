# Lessons learned

Add an entry whenever a bug, wrong assumption or repeated mistake costs time. Read this before debugging.

Format:
- Date | Area | What went wrong | Root cause | Fix / rule to follow next time

- 2026-11-22 | Testing (RNTL v14 + React 19) | `render(<Component />)` threw `getByText is not a function` when called synchronously | In RNTL v14 with React 19, `render` is asynchronous and returns a Promise | Always `await render(...)` in component tests.
- 2026-11-22 | Supabase / Jest (Node 20) | Supabase client initialization threw `Node.js 20 detected without native WebSocket support` during Jest tests | Node.js 20 does not expose native WebSocket in Jest's environment | Add `global.WebSocket = require('ws')` in `jest.setup.js`.
- 2026-12-06 | Local SQLite Persistence (`app/_layout.tsx` & `localDb/index.ts`) | Saved memories vanished after closing app & heatmap queries misbehaved | `runLocalMigrations()` was never invoked at boot, so `ExpoLocalDb.db` stayed `null` and silently fell back to RAM `InMemoryDatabase` | Run `await runLocalMigrations()` during root startup before rendering routes; never silently swap native SQLite errors to RAM fallback.
- 2026-12-06 | Expo SDK 58 CLI & Metro (`Promise.withResolvers`) | `npx expo start` / `export` crashed on bundle start under Node `v20.18.1` | SDK 58 `@expo/metro` requires Node `>= 22.13.0` (`Promise.withResolvers`) | Ensure `node -v >= 22.13.0` (`fnm use 22`) and pass `--localhost --android` when phone is not on laptop's LAN.
- 2026-12-07 | Expo SDK 58 `expo-media-library` | Importing `getAssetInfoAsync` from `expo-media-library` fails lint & throws at runtime in SDK 58 | Legacy methods moved to `expo-media-library/legacy` while v2 exports `Asset`/`Album`/`Query` | Import `getAssetInfoAsync` from `expo-media-library/legacy` (or use `Asset.getInfo()`).
