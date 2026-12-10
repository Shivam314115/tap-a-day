# Design Tokens: Tap a Day (Paper Notebook UI)

Source of truth implemented in `src/theme/`.

## Tone & Identity
Tactile digital notebook: warm off-white paper, thin pale blue `28dp` ruled horizontal lines, pink vertical margin line, clean Polaroid/paper-card shadows, playful ink highlights, zero guilt/shaming streak copy.

## Brand, Paper & Ink Palette (`src/theme/colors.ts`)
| Token | Light | Dark |
|---|---|---|
| `background` | `#F3F0E6` | `#1C1B19` |
| `surface` | `#FAF8F2` | `#242220` |
| `surfaceVariant` | `#EAE7DC` | `#2E2B28` |
| `onSurface` | `#191919` | `#EAE6DC` |
| `onSurfaceMuted` | `#5E5B54` | `#A8A399` |
| `outline` | `#D3CEC0` | `#4A4640` |
| `inkOutline` | `#191919` | `#C8C2B6` |
| `primary` | `#C81E64` | `#F279A6` |
| `onPrimary` | `#FFFFFF` | `#191919` |
| `danger` | `#B82D2D` | `#E57373` |
| `notebook.notebookBlue` | `#BCD6DA` | `#2D3D42` |
| `notebook.marginPink` | `#EE8BA9` | `#A85872` |
| `notebook.violet` | `#704CB0` | `#9A7FD1` |
| `notebook.softGreen` | `#B3CDB9` | `#6C8E75` |
| `notebook.tapePeach` | `#EAB69A` | `#A97B62` |

### Notebook Ink Colors (`colors.*.notebook.inkColors`)
- **Black Ink**: `#191919` (Light) / `#EAE6DC` (Dark)
- **Fountain Blue**: `#1E4D8C` (Light) / `#7FB3F5` (Dark)
- **Rose Pink**: `#C81E64` (Light) / `#F279A6` (Dark)
- **Plum Violet**: `#704CB0` (Light) / `#B79CED` (Dark)
- **Forest Green**: `#256046` (Light) / `#83C5A3` (Dark)
- **Warm Sepia**: `#734222` (Light) / `#D9A782` (Dark)

## Typography (`src/theme/typography.ts` & `src/theme/fonts.ts`)
- **Unified Two-Font Rule**:
  - **All UI Chrome (`DM Sans`)**: navigation headers, dates, subtitles, card timestamps, buttons, section titles, empty states, and modals use `DMSans_400Regular`, `500Medium`, `600SemiBold`, `700Bold`.
  - **User Journal Writing & Reading (`journalFont.fontFamily`, selectable in Settings)**:
    - `IndieFlower_400Regular` (default, casual)
    - `ShadowsIntoLight_400Regular` (neat & delicate; also preserved on `"How do you feel today?"` in `write.tsx`)
    - `DawningofaNewDay_400Regular` (expressive cursive cover/script)
- **Ruled Line Metric**: `NOTEBOOK_LINE_HEIGHT = 28` (`includeFontPadding: false` on ruled editors/readers).
- *Important*: Never pass `fontWeight: 'bold'` with 400-weight handwriting fonts (prevents Android system font fallback).

## Paper & Ink Motion System (`src/theme/motion.ts`, `src/animation/`)
- **Durations**: `instant: 100ms`, `fast: 150ms`, `normal: 220ms`, `deliberate: 300ms`, `expressive: 400ms`, `pageTransition: 320ms`.
- **Metaphors**: tactile paper-press springs (`PrimaryButton`, `SecondaryButton`, `MemoryCard`, `PolaroidCard`, FAB), SVG hand-drawn ink circles (`AnimatedInkCircle`), rubber-stamp mood pops (`MoodChip`), ink save checkmarks (`AnimatedSaveStamp`), paper sheet swipe/slide modals (`AppBottomSheet`, `PhotoViewerModal`), and calm pencil loading marks (`AnimatedPencilLoader`).
- **Reduced Motion**: Global `useReducedMotion()` (`AccessibilityInfo`) and subtle `src/platform/haptics/` integration.

## Mood Palette (`src/theme/moodPalette.ts`) & Compact->Expanded `MoodChip`
- 8 moods (`happy`, `calm`, `excited`, `grateful`, `tired`, `sad`, `anxious`, `loved`) always pair **color + Ionicons glyph + label**.
- Unselected `MoodChip`s render compact (`minHeight: 34`) with notebook paper background (`theme.colors.background`); selected `MoodChip`s enlarge (`minHeight: 48`) and fill with their mood color.

## Paper Shadows & Component Baseline (`src/theme/shadows.ts`)
- `shadows`: `paper`, `raised`, `polaroid`, `sheet`.
- **Add Sheet**: 5 active capture tiles — **Write**, **Photo**, **Video**, **Voice note**, **Place**.
- **Voice Recorder**: Tap to Record / Tap to Stop with live waveform visualizer (`expo-audio`).
- **Video Card (`VideoMemoryCard`)**: Native `expo-video` player inside Polaroid frame showing duration and origin (`Saved in app folder` vs `Linked from gallery (no copy)`).
- **Accessibility**: Minimum `48dp` targets on primary controls (`44dp` calendar cells), WCAG AA `>= 4.5:1` contrast on all mood fills & ink colors (`contrast.test.ts`), support up to `200%` text scale.
