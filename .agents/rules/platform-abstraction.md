# Platform abstraction

Goal: Android now, iOS in V3, a read-only web reader in V4, with no screen rewrites.

- Wrap each native-touching library in `src/platform/<capability>/` with:
  - `index.ts` exporting the interface and the default implementation
  - `<capability>.native.ts` and, when needed, `<capability>.web.ts`
- Capabilities: `appLock`, `notifications`, `location`, `maps`, `audioRecorder`, `audioPlayer`, `imagePicker`, `imageCompressor`, `secureStore`, `localDb`, `share`, `fileSystem`, `widget` (V2+).
- Screens, hooks and repositories import from `src/platform/*` only.
- For each wrapper write a one-paragraph note in docs/DECISIONS.md: library chosen, web/iOS status, fallback.
- Home-screen widgets are native code per platform (Android first in V2, iOS in V3). Do not start them before V2.
- Web reader (V4) needs only: auth, signed-URL media, Calendar and Memory Story views. Keep those components free of native-only imports.
