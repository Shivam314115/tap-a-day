# Design tokens (enforcement)

- The full token list is in docs/design/DESIGN_TOKENS.md; the rules are in docs/DESIGN_SYSTEM.md.
- Colors, typography, spacing, radii, elevation and motion come only from `src/theme/` via `useTheme()`.
- No hex strings, magic numbers for sizes, or font names outside `src/theme/`.
- Mood colors are used only for: calendar day cells, mood chips and dots, weekly mood chart, Year in Review top mood.
- The heat-map uses its own single-hue ramp and never mood colors.
- Every mood is shown as color + glyph (+ label on Day Page, Story and Search filter).
- Verify text contrast on every mood fill in light and dark themes; adjust the foreground, not the mood hue; record results in docs/DECISIONS.md.
- Add a new token to the theme files first, then use it. Never inline a one-off value.
