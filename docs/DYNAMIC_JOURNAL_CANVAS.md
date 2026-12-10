# Dynamic Journal Canvas, Checklist & Media Layout Spec

Defines the tactile physical-notebook upgrades across `app/(tabs)/home.tsx`, `app/write.tsx`, `app/day/[date].tsx`, `app/video.tsx`, and shared notebook components.

---

## 1. Mood Check-In on Today & Distraction-Free Journal Bottom Dock

- **Today Tab (`app/(tabs)/home.tsx`)**: Hosts `"How do you feel today?"` (`Shadows Into Light`) + horizontal `MoodChip`s directly under the Today header & streak pill. Tapping a mood chip saves or updates today's `local_memories` record immediately and syncs cleanly in the background.
- **Journal Editor (`app/write.tsx`)**: Focuses 100% on the writing sheet and scrapbook canvas (no mood bar or zoom buttons cluttering the screen):
  1. **Giant Pinch-Zoomable 2D Paper Sheet** (`960 x 1800 dp`): Left-hand `340dp` lined writing column (`NOTEBOOK_LINE_HEIGHT = 28`) + wide freeform scrapbook canvas for dragging photos, videos, voice memos, and floating notes side by side.
  2. **Very-Bottom Pen & Notebook Toolbar**:
     - Collapsible `Pen · Fine / Gel / Felt` + 6 WCAG ink color swatches
     - Horizontal scrollable tool strip (`- ` bullet list, `> ` quote, `+ Task`, `+ Photo`, `+ Video`, `+ Voice`, `+ Floating Note`)

---

## 2. Cursive & Handwriting Baseline Alignment (`journalFontStore.ts`)

Every bundled handwriting font aligns cleanly onto the `28dp` horizontal ruled lines (`NotebookBackground`) rather than floating between lines or clipping ascenders:

| Font Family | `fontSize` | `lineHeight` | `baselineOffset` (`paddingTop`) |
| :--- | :---: | :---: | :---: |
| `IndieFlower_400Regular` | `18` | `28` | `4` |
| `ShadowsIntoLight_400Regular` | `18` | `28` | `4` |
| `DawningofaNewDay_400Regular` (Cursive) | `21` | `28` | `6` |

- `titleInput` snaps cleanly to exact `28dp` multiples (`56dp`).
- No variable-height toolbars sit above the ruled `bodyInput` phase inside `pageContent`.

---

## 3. OneNote-Style Pinch-to-Zoom Giant Sheet & Draggable Media (`DraggablePolaroid.tsx`)

- **Pure Two-Finger Pinch-to-Zoom (`0.45x` – `2.5x`)**: Captures 2-finger pinch gestures anywhere on `journal-pinch-canvas` (zero `+` / `-` zoom buttons) while updating outer 2D `ScrollView` bounds from the `960dp` width and a height of at least `1800dp`; the sheet grows vertically as content requires.
- **Easy Dragging for Photos, Videos, Voice Notes & Notes**:
  - `DraggablePolaroid` (photos), `DraggableVideoCard` (videos), `DraggableVoiceCard` (voice memos), and `DraggableInkNote` ("write anywhere" notes) share `useCanvasDrag` and automatically pause parent `ScrollView` scrolling (`onDragStateChange`) while dragged so positioning items across the `960 x 1800 dp` sheet is effortless.
  - Tap the floating-note tool, then tap anywhere on the paper to create an editable note at that point. Existing notes can still be moved.
  - The measured title/body/checklist area defines a minimum item position. Photos, videos, voice notes, and floating notes shift below that content, snap to ruled lines, stay within the paper width, and avoid overlapping. The canvas grows vertically when content extends beyond its base height.
  - Resolved positions persist directly on `local_memory_items` (`pos_x`, `pos_y`, `item_meta`).

---

## 4. Physical Notebook Checklists & Habit Tracking (`taskRepository.ts`)

- Square ink checkboxes (`[ ]` / `[✓]` with strikethrough) inside `write.tsx` and `day/[date].tsx`.
- Optional habit tag (`Read`, `Walk`, `Water`, `Meditate`, `Journal`, or custom `habit_key`) rolls up into completion counts and active streaks in `Insights`, and exports via the upcoming **User API**.

---

## 5. Direct Caption Inside Video (`app/video.tsx`, `VideoMemoryCard.tsx`)

- In `app/video.tsx`, the handwritten caption `<TextInput>` overlays directly inside the bottom strip of the video player preview frame itself (above native controls / safe frame margin) rather than in a separate box underneath.
- `VideoMemoryCard` renders saved video captions neatly inside a translucent paper strip overlaid inside the frame bottom.

## Tidy Page action

The canvas offers an explicit **Tidy Page** action. Deterministic layout rules place media and floating notes below the measured written/checklist region, align them to ruled lines, keep them within paper bounds, and avoid collisions. The action keeps a one-step in-memory undo snapshot; normal Save persists the resulting positions. Users can still drag items freely afterward. No SLM computes coordinates.
