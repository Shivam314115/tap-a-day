---
description: Build a feature cleanly across persistence, domain logic, media, and UI
---
# New feature

1. Check relevant design & architecture docs (`docs/SCREENS.md`, `docs/FLOWS.md`, `docs/DATA_MODEL.md`, `docs/ARCHITECTURE.md`).
2. Local Schema: if SQLite columns/tables change, add an idempotent migration in `src/platform/localDb/migrations.ts` + update `localMemoryRepository.ts`.
3. Media / Files: route any local file storage through `src/features/media/localMediaManager.ts` (respecting app folder vs zero-duplication gallery links).
4. Platform Wrapper: wrap any new native SDK API behind a TypeScript interface in `src/platform/` and mock it in `jest.setup.js`.
5. State & UI: use `src/theme/` tokens and Paper Notebook components (`src/components/`); wire `useFocusEffect` where screens need refresh after navigation.
6. Tests: write/update Jest + RNTL tests for repositories, media policy, and screen flows.
7. Run `/finish-task`.
