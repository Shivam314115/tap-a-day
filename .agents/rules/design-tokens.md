# Design Tokens (Enforcement)

- Full Paper Notebook token values live in `docs/design/DESIGN_TOKENS.md`; rules live in `docs/DESIGN_SYSTEM.md`.
- Colors, typography, spacing, radii, shadows, and motion come strictly from `src/theme/` via `useTheme()` and `useJournalFont()`.
- Zero raw hex color literals (`#...`) outside `src/theme/` (verified by `noHexOutsideTheme.test.ts`).
- Handwriting fonts (`IndieFlower_400Regular`, `ShadowsIntoLight_400Regular`, `DawningofaNewDay_400Regular`) are 400-weight; never apply `fontWeight: 'bold'`.
- Every mood pairs **color + glyph + label** (never color alone). Mood colors appear only on `MoodChip`, `MoodDot`, `MoodBadge`, calendar cells, and recaps; the Year Heatmap uses `heatmapPalette.ts`.
- Verify >= 4.5:1 WCAG AA text contrast for all mood fills and ink colors (`contrast.test.ts`).
