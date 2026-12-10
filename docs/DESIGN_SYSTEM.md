# Design System

Token values live in `docs/design/DESIGN_TOKENS.md`. This file defines theme organization and component usage. Enforcement rules for the agent live in `.agents/rules/design-tokens.md`.

## Implementation (`src/theme/`)
- `colors.ts`: warm paper light/dark palette + `notebook` subpalette + `inkColors`
- `typography.ts` & `fonts.ts`: `DM Sans` UI fonts + 3 bundled Google handwriting fonts (`IndieFlower_400Regular`, `ShadowsIntoLight_400Regular`, `DawningofaNewDay_400Regular`), `NOTEBOOK_LINE_HEIGHT = 28`
- `journalFontStore.ts`: persisted default handwriting font, pen nib (`Fine`/`Gel`/`Felt`), and ink color state
- `moodPalette.ts` & `heatmapPalette.ts`: 8 mood fill/foreground pairs & 5-level heatmap scale
- `spacing.ts`, `radii.ts`, `shadows.ts`, `motion.ts`, `theme.ts`, `useTheme.tsx`

## Shared Notebook Components (`src/components/`)
- **Surfaces & Backgrounds**: `NotebookBackground`, `PaperSurface`, `PaperNote` (washi-tape sticky notes), `PaperDivider`
- **Media & Cards**: `PolaroidCard`, `VideoMemoryCard`, `VoiceNoteCard`, `WaveformVisualizer`, `MemoryCard`, `MapPreview`, `PhotoViewerModal`
- **Moods & Calendar**: `MoodChip`, `MoodDot`, `MoodBadge`, `CalendarDayCell`, `HeatmapCell`, `YearHeatmap`, `StreakPill`, `HandDrawnHighlight`
- **Controls & Sheets**: `PrimaryButton`, `SecondaryButton`, `EmptyState`, `SectionHeader`, `AppBottomSheet`, `AddSheet`
- **Motion Primitives (`src/animation/`)**: `useReducedMotion`, `usePressAnimation`, `useEntranceAnimation`, `useStampAnimation`, `useInkDrawProgress`, `AnimatedNotebookEntrance`, `AnimatedInkCircle`, `AnimatedSaveStamp`, `AnimatedPencilLoader`, `AnimatedDoodleCharacter`

## Rules
1. Zero raw hex literals outside `src/theme/` (verified by `noHexOutsideTheme.test.ts`).
2. Never pass `fontWeight` alongside 400-weight bundled handwriting fonts.
3. Consistent 2-font rule: `DM Sans` for all UI chrome; user-chosen `journalFont` strictly for journal prose, prompts, titles, and captions.
4. Moods pair color + glyph (+ label in Detail/Story/Search). Heatmap never uses mood fills.
5. Light & dark themes, reduced motion (`AccessibilityInfo`), and `>= 4.5:1` contrast verified via Jest (`contrast.test.ts`).
