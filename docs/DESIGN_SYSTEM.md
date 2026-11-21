# Design system

Token values live in `docs/design/DESIGN_TOKENS.md`. This file defines how they are used. Enforcement rules for the agent are in `.agents/rules/design-tokens.md`.

## Implementation (React Native)
`src/theme/`:
- `colors.ts` (surfaces, text, primary, danger; light and dark)
- `moodPalette.ts` (8 moods: fill light/dark, foreground, glyph id, label)
- `heatmapPalette.ts` (5 levels, light/dark)
- `typography.ts` (Inter UI, Lora reading; scale)
- `spacing.ts`, `radii.ts`, `motion.ts`
- `theme.ts` + `useTheme()` using the system color scheme

Shared components in `src/components/`: MoodChip, MoodDot, CalendarDayCell, HeatmapCell, MemoryCard, PrimaryButton, SecondaryButton, EmptyState, SectionHeader, AppBottomSheet, ContributorBadge (V2), StreakPill.

## Rules
1. No literal colors, font sizes, spacing, radii or durations outside `src/theme/`.
2. Mood = color + glyph (+ label on Day page, Story, Search filter). Never color alone.
3. Mood colors only in: calendar day cells, mood chips and dots, weekly mood chart, Year in Review top mood.
4. Heat-map uses its own ramp; it never uses mood colors.
5. Light and dark themes for every screen; text scaling to 200%; no fixed-height text containers; reduced motion respected.
6. Touch targets at least 48dp (44dp calendar cells with 8dp spacing).
7. Contrast AA on all text and legends; verify mood fills with a script and adjust foreground, not hue.
8. Copy tone: calm, short, gentle. No guilt, no shaming.
9. Prefer 1dp outlines over shadows; shadows only on bottom sheets and the FAB.
10. Empty and error states: icon + one line + one action; no illustrations in V1.

## Review
Run `/design-review` after any UI change. The dev-only Design Gallery route is the reference for every token and component.
