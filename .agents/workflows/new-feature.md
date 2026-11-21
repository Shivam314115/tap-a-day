---
description: Build a feature in the correct order across data, logic and UI
---
# New feature

1. Confirm the feature is in the current milestone in `docs/TASKS.md`. If not, stop.
2. Read the relevant entries in `docs/SCREENS.md`, `docs/FLOWS.md`, `docs/DATA_MODEL.md` and `docs/PLANS_ENTITLEMENTS.md`.
3. Schema: if tables or columns change, run `/new-migration` first.
4. Types and schemas: add zod schemas and derived types in `src/features/<name>/`.
5. Repository: implement data access with typed errors; add unit tests with a mocked client.
6. Platform: if a native capability is needed, add or reuse a wrapper in `src/platform/`.
7. Hooks: TanStack Query hooks and any Zustand store.
8. UI: build with tokens and shared components only. Include loading, empty, error and offline states.
9. Tests: component test for the main flow.
10. Run `/finish-task`.
