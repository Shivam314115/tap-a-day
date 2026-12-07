# Privacy and Security

- **Local-First Default**: User journals and media reside locally in SQLite (`tapaday.db`) and `tapaday_media/`, usable completely offline without requiring login or cloud storage.
- **App Lock**: Salted SHA-256 PIN stored in `expo-secure-store` (`tap_a_day_pin_hash`, `tap_a_day_pin_salt`, `tap_a_day_biometric_enabled`, `tap_a_day_lock_configured`) + biometrics via `src/platform/appLock`, never in plain SQLite.
- **Zero Content Leakage**: Never log journal text, captions, places, titles, tokens, or signed URLs.
- **Secrets**: Only `EXPO_PUBLIC_*` anon environment keys may appear in `.env`; keep secrets ignored in git and `.env.example` clean.
- **Complete Deletion & Safe External Links**: Wiping app data (`deleteAccountService.ts`) clears all `local_*` SQLite tables, `tapaday_media/`, and App Lock SecureStore keys, **while leaving external device gallery files untouched**.
