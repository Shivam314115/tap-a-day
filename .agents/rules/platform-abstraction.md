# Platform Abstraction

Goal: Android first, iOS-ready, cleanly testable in Jest and readable in Web.

- Wrap native capabilities behind TypeScript interfaces in `src/platform/<capability>/index.ts`:
  - Existing capabilities: `appLock/`, `audio/`, `crypto/`, `imageCompressor/`, `imagePicker/`, `localDb/`, `location/`, `network/`, `notifications/`, `secureStore/`.
- Screens and domain managers import `src/platform/*` interfaces or `src/features/media/localMediaManager.ts` rather than coupling UI screens directly to native SQLite or FileSystem internals.
- Remember Expo SDK 58 legacy imports where needed (`expo-file-system/legacy`, `expo-media-library/legacy`).
- Update mocks in `jest.setup.js` whenever a new native package is introduced.
