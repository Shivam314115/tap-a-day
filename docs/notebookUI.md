# Complete UI/UX Redesign: Paper Notebook Theme (Implemented Baseline)

> **Status**: Implemented across `src/theme/`, `src/components/`, and all primary routes (`app/`). Subsequent Daily Reflection updates also moved handwriting font style selection to Settings, replaced Bold/Italic/Heading controls with the Pen Nib & Ink Color selector, styled `"How do you feel today?"` in `ShadowsIntoLight_400Regular`, made unselected `MoodChip`s compact & paper-colored, and integrated `NotebookBackground` inside scrollable writing/reading surfaces (`lineHeight: 28`).

## 1. Design Direction

I want to completely transform the visual identity and UI/UX of my existing daily journaling and memory-saving application.

The new design direction is:

**Illustrated Analog Memory Journal — a playful digital notebook with ruled paper, handwritten typography, scrapbook elements, Polaroid photographs, subtle paper shadows and quirky hand-drawn illustrations.**

I have provided a reference image showing the visual direction I want:

- Warm off-white notebook paper.
- Thin, pale blue horizontal notebook lines.
- A thin pink vertical margin line.
- Black ink drawings and quirky illustrations.
- Purple and pink decorative accents.
- Minimal, spacious layouts.
- A personal sketchbook / scrapbook feeling.

The application should feel like someone's personal physical diary brought to life digitally.

This is not a request to simply change the background color. I want a complete visual transformation across the entire application.

**Your responsibility is to inspect the existing project, understand its architecture, establish a consistent design system, and implement the redesign across all screens.**

Do not unnecessarily rewrite working business logic or backend architecture.

---

## 2. First: Understand the Existing Project

Before modifying anything:

1. Inspect the complete project structure.
2. Inspect the current theme provider, font loading, color tokens and typography.
3. Inspect every screen and reusable component.
4. Understand existing navigation and state management.
5. Identify existing visual components that need to be redesigned.
6. Inspect available bundled font files and illustration assets.
7. Check the current Git status.

The existing application uses:

- Expo SDK ~58.
- React Native 0.88.
- React 19.
- Expo Router file-based navigation.
- Zustand for application state.
- AsyncStorage and SecureStore.
- SQLite for offline-first memory storage.
- Supabase for authentication, database and cloud synchronization.
- A background sync worker and queued media uploads.

The codebase already has a reusable component system and theme provider.

Do not discard this architecture.

Important: There may be existing uncommitted UI changes. Never reset, overwrite or blindly revert existing work. Inspect the actual implementation before making changes.

---

## 3. Typography System

Typography is one of the defining characteristics of the new design.

I have selected four font roles.

### A. Main UI Font: DM Sans

Use DM Sans as the primary application interface font.

Use it for:

- Navigation.
- Buttons.
- Settings.
- Calendar dates.
- Search fields.
- Filter labels.
- Metadata.
- Notifications.
- Form inputs.
- Error messages.
- Functional headings.

Use these weights:

- Regular 400.
- Medium 500.
- SemiBold 600.
- Bold 700.

DM Sans should make the application feel polished and readable while the other fonts provide its handwritten personality.

### B. Handwritten Fonts

I want to include three handwriting fonts.

#### 1. Indie Flower

Personality: Friendly, casual, rounded handwriting.

Use for:

- Default journal writing style.
- Daily prompts.
- Informal annotations.
- Personal notes.

#### 2. Shadows Into Light

Personality: Delicate, neat, natural handwriting.

Use for:

- Journal writing alternative.
- Dates.
- Small personal annotations.
- Captions.

#### 3. Dawning of a New Day

Personality: Expressive, flowing cursive handwriting.

Use for:

- Decorative headings.
- Special memory titles.
- Signatures.
- Occasional decorative phrases.

Do not use this font for small UI labels or long functional text.

### C. Fallback Font

Provide a reliable system-font fallback.

If a custom font fails to load, the application must continue working without missing-glyph or blank-text issues.

Do not make any screen dependent on successful custom font loading.

### D. Font Selection in the Journal Editor

I want users to be able to personalize how their journal entries look.

Add a font-selection feature to the writing screen.

Provide three selectable handwriting fonts:

- Indie Flower.
- Shadows Into Light.
- Dawning of a New Day.

Include a live preview for every option.

Store the user's selected preference so it persists across sessions.

Use Indie Flower as the default.

Keep application UI typography separate from journal typography.

The selected journal font must also be respected when displaying previously saved memories.

Important typography rules:

- Do not simulate bold weights for fonts that do not provide them.
- Maintain comfortable paragraph spacing.
- Ensure handwriting remains readable on mobile screens.
- Respect Android font scaling and accessibility settings.
- Avoid using decorative fonts for tiny metadata.

---

## 4. Color Palette

Create a centralized design-token system.

Use the following palette:

| Token | Hex | Purpose |
|---|---|---|
| `paper` | `#F3F0E6` | Main background |
| `paperRaised` | `#EAE7DC` | Raised paper surfaces |
| `ink` | `#191919` | Primary text |
| `inkMuted` | `#77746D` | Secondary text |
| `notebookBlue` | `#BCD6DA` | Horizontal paper lines |
| `marginPink` | `#EE8BA9` | Vertical margin and highlights |
| `violet` | `#704CB0` | Illustrations and accents |
| `highlight` | `#F4D987` | Important memories |
| `softGreen` | `#B3CDB9` | Mood accents |
| `tapePeach` | `#EAB69A` | Decorative scrapbook elements |

Color usage principles:

- Approximately 80% neutral paper and ink colors.
- Approximately 15% secondary colors.
- Approximately 5% strong decorative accents.

Do not introduce excessive colors.

Use the eight existing moods, but represent them using small colored marks, stamps or illustrations rather than large saturated cards.

Maintain adequate text contrast.

All color values must live inside the theme system. Do not scatter hardcoded hex values across screen components.

Continue using the existing theme provider.

---

## 5. Notebook Background System

Create a reusable component:

`NotebookBackground.tsx`

The component should reproduce the visual appearance of the reference notebook.

It should include:

1. Warm off-white paper.
2. Thin horizontal blue rules.
3. A vertical pink margin line.
4. Optional extremely subtle paper grain.
5. Configurable line spacing and margin position.

Use approximately 28–30dp between horizontal rules.

Use a lightweight implementation suitable for React Native.

Prefer an efficient SVG or lightweight vector/background implementation when available. Avoid unnecessarily loading large background images.

The background must:

- Fill the available screen.
- Work with scrolling content.
- Respect safe areas.
- Not intercept touch events.
- Work behind the keyboard without visual problems.
- Remain performant on lower-end devices.

Create variants:

- `fullNotebook`: complete notebook lines and vertical margin.
- `subtlePaper`: plain warm paper with extremely subtle texture.
- `plainPaper`: clean paper without lines.

Use full notebook styling for journal-oriented screens. Use subtle or plain paper on dense functional screens where lines could interfere with readability.

---

## 6. Shadows, Borders and Paper Surfaces

The application should have a physical paper-layer feeling.

Introduce subtle shadows.

Suggested hierarchy:

- Normal paper surface: 1–2dp subtle shadow.
- Raised paper note: 3–5dp soft shadow.
- Modal/bottom sheet: 8–12dp diffuse shadow.

Use platform-appropriate React Native shadow and elevation implementations.

Do not apply shadows to everything.

Create reusable components:

- `PaperSurface`
- `PaperNote`
- `PaperDivider`
- `PaperBottomSheet`
- `PaperCard`

Visual rules:

- Prefer thin ink-colored outlines.
- Use slightly imperfect or hand-drawn borders only for decorative elements.
- Keep functional buttons and inputs geometrically consistent.
- Avoid excessive rounded cards.
- Avoid glassmorphism.
- Avoid gradients and glossy surfaces.
- Avoid excessive shadows.

The goal is paper layering, not floating modern dashboard cards.

---

## 7. Illustration and Doodle Language

The reference image contains unusual black ink characters and small decorative drawings.

I want this to become a recognizable part of the application's identity.

Illustration characteristics:

- Black ink.
- Quirky, playful characters.
- Slightly imperfect hand-drawn outlines.
- Solid black silhouettes where appropriate.
- Occasional violet and pink details.
- Transparent backgrounds.
- No glossy 3D effects.
- No generic corporate illustrations.

Create a reusable `DoodleSticker` or `DoodleIllustration` component.

Use illustrations meaningfully:

- Home screen: small decorative character.
- Empty journal: character holding a pencil.
- Empty calendar: small spider or creature.
- Empty search: character holding a magnifying glass.
- Successful backup: happy character.
- Onboarding: playful illustrated characters.
- Loading states: subtle doodle animations.

Avoid placing illustrations everywhere.

The interface must remain useful and readable.

Use existing illustration assets if available. If an illustration needs to be created, use a consistent visual style rather than mixing unrelated icon sets.

---

## 8. Transform Every Application Screen

Do not redesign only Home.

Apply the new design language consistently to the entire application.

### A. Home Screen

Transform the existing Home dashboard into the first page of a personal notebook.

Retain:

- Greeting.
- Current date.
- Daily reflection prompt.
- Streak information.
- Recent memories.
- Add-memory action.

Visual changes:

- Replace conventional rectangular dashboard cards with paper sections.
- Use a handwritten-style title.
- Display the daily prompt as a paper note.
- Use horizontal notebook dividers.
- Show recent memories as Polaroid-style entries.
- Add occasional doodles.
- Keep the add-memory action visually distinctive.

The Home screen should feel welcoming and personal.

### B. Calendar

The calendar is the central feature of the product.

Preserve its existing month and year views.

Visual changes:

- Use DM Sans for calendar numbers.
- Use handwritten typography for month headings.
- Use a hand-drawn pink circle for today's date.
- Use a violet circle or outline for the selected date.
- Use tiny colored dots for dates containing memories.
- Use a small star for highlighted memories.
- Use subtle mood-colored indicators.
- Reduce unnecessary grid borders.

The calendar should resemble a monthly planner drawn inside a notebook.

Ensure dates remain easy to scan and tap.

Maintain the existing date navigation and year heatmap functionality.

### C. Day Detail Page

This should be one of the most beautiful screens in the application.

The day page should feel like opening an old diary entry.

Preserve all existing functionality:

- Date.
- Journal title.
- Mood.
- Written memories.
- Photographs.
- Photo captions.
- Voice notes.
- Location.
- People.
- Edit and delete actions.
- Highlighted memories.

Visual changes:

- Display the date as a handwritten annotation.
- Use the user's selected journal font for saved text.
- Present the actual writing directly on a paper surface.
- Use colored mood stamps.
- Display photographs as Polaroids.
- Add handwritten captions beneath photographs.
- Style location as a small location stamp.
- Give voice recordings a small audio/cassette-inspired appearance.
- Use subtle decorative illustrations.

Avoid putting the entire memory inside one large generic card.

The content should feel like one continuous personal notebook page.

### D. Write Memory Screen

Create a distraction-free digital notebook writing experience.

Requirements:

- Full ruled-paper writing background.
- User-selectable handwriting font.
- Line-height aligned with notebook rules.
- Comfortable paragraph spacing.
- Minimal formatting toolbar.
- Mood selection.
- Highlight toggle.
- Auto-save indicator.
- Clear save and navigation actions.

The text should visually sit on the notebook rules.

Use the selected font consistently when editing and later reading that memory.

Do not break existing draft autosave or SQLite persistence.

### E. Photos Screen

Make the photo gallery resemble a physical scrapbook.

Use:

- Polaroid-style photographs.
- White photograph borders.
- Subtle shadows.
- Small handwritten captions.
- Dates underneath photographs.
- Occasional washi-tape decorations.
- Responsive two-column or three-column layouts.

Do not rotate all photographs heavily. Keep the gallery usable.

Preserve existing image selection, compression, uploading and quota functionality.

### F. Voice Notes Screen

Give voice notes an analog audio-recording aesthetic.

Use:

- Violet ink waveforms.
- Circular playback buttons.
- Handwritten titles.
- Recording duration.
- Date and caption.
- Small cassette-inspired illustrations where appropriate.

Preserve recording, playback, duration limits and upload behavior.

### G. Place Screen

Make the location experience feel like adding a location stamp to a journal.

Use:

- Paper surfaces.
- Small location labels.
- Handwritten place annotations.
- Clean map previews.
- Minimal decorative location illustrations.

Do not compromise map functionality.

### H. Search and Collection

Make searching through memories feel like browsing an old journal collection.

Use:

- Underlined paper-style search field.
- DM Sans for search input.
- Small filter labels.
- Mood stamps.
- Paper-style search results.
- Handwritten date headings.
- Small photo previews.

Preserve existing local and online search behavior.

### I. Year Heatmap

Create a notebook-inspired annual memory overview.

Use:

- Muted ink and paper shades.
- Carefully spaced cells.
- Small date labels.
- Minimal borders.
- Pink and violet annotations.

Do not make it resemble a conventional analytics dashboard.

### J. Settings and Profile

Keep settings relatively minimal.

Use:

- Paper background.
- DM Sans typography.
- Thin notebook dividers.
- Simple line icons.
- Paper-style profile image frame.
- Clear functional switches and buttons.

Security, privacy, backup and export actions must remain recognizable and easy to use.

### K. Onboarding and Authentication

Use the same visual identity from the first interaction.

- Illustrated welcome screen.
- Handwritten decorative headlines.
- Paper backgrounds.
- Clean DM Sans form fields.
- Minimal doodles.
- Consistent buttons and spacing.

Make onboarding warm without making registration or login difficult.

---

## 9. Navigation Redesign

Transform the current bottom tab bar into a notebook-inspired navigation bar.

Suggested tabs:

1. Today
2. Calendar
3. Search
4. My Shelf

Use:

- Minimal line icons.
- DM Sans labels.
- Paper-colored background.
- Small pink underline or hand-drawn selected-state indicator.
- Thin upper divider.

Keep navigation compact and accessible.

Do not use oversized illustrations in the navigation bar.

---

## 10. Reusable Component Library

Create or redesign the following components.

### Paper components

- `NotebookBackground`
- `PaperSurface`
- `PaperNote`
- `PaperDivider`
- `PaperBottomSheet`
- `NotebookInput`

### Scrapbook components

- `PolaroidCard`
- `DoodleSticker`
- `DoodleIllustration`
- `MemorySticker`
- `MoodStamp`
- `HandDrawnHighlight`
- `MemoryTimeline`

### Functional components

- `InkButton`
- `NotebookTabBar`
- `VoiceNoteWidget`
- `CalendarDayCell`
- `MemoryCard`
- `HandwrittenEmptyState`

Components must be reusable and consistently themed.

Avoid duplicating nearly identical styles across multiple screens.

---

## 11. Motion and Micro-interactions

Introduce restrained interactions that reinforce the paper metaphor.

| Interaction | Animation |
|---|---|
| Opening memory | Subtle page reveal |
| Selecting date | Pink circle drawing effect |
| Saving memory | Small ink stamp |
| Adding photograph | Polaroid slides into place |
| Selecting mood | Small stamp animation |
| Opening bottom sheet | Paper sheet slides up |
| Successful backup | Small doodle reaction |

Keep most interactions around 150–250ms.

Avoid elaborate page-flipping animations during ordinary navigation.

Respect reduced-motion accessibility settings.

---

## 12. Dark Mode

Do not simply invert the light theme.

Create a separate night-notebook aesthetic.

Use:

- Dark charcoal paper.
- Light ink.
- Muted blue notebook rules.
- Soft pink margin.
- Desaturated violet accents.
- Carefully adjusted illustrations.

Maintain contrast and readability.

Preserve the existing system/light/dark theme selection behavior.

---

## 13. Functional Requirements: Do Not Break Existing Features

This is extremely important.

The redesign is primarily a frontend visual transformation.

Preserve all existing functionality, including:

- Authentication.
- App lock and PIN.
- Biometric authentication.
- User profile.
- Daily reminders.
- Journal creation and editing.
- Draft autosave.
- SQLite offline-first storage.
- Background cloud synchronization.
- Photo compression.
- Queued media uploads.
- Voice recording and playback.
- Location detection.
- Month calendar.
- Year heatmap.
- Search.
- Memory highlights.
- Backup and export.
- Privacy controls.
- Account deletion.

Also preserve existing business rules:

- The 30-day memory immutability rule.
- Non-punitive streak behavior.
- Maximum one reminder notification per day.
- Offline-first local saving.
- Existing permissions and access controls.

Do not replace working features with static mockups.

Do not use dummy memory data to make screens look populated.

Use the existing real application data.

Do not change database schemas unless absolutely necessary. The journal font preference should use the existing settings/profile persistence architecture where practical.

---

## 14. Technical Quality Requirements

Maintain the existing design architecture.

- All colors must come from centralized theme tokens.
- All typography must use centralized font tokens.
- All shadows must come from centralized shadow definitions.
- Reusable components should not contain duplicated styling logic.
- Bundle fonts locally.
- Avoid unnecessary dependencies.
- Avoid unnecessary background images.
- Avoid performance-heavy blur and texture effects.
- Preserve responsive layouts.
- Preserve Android compatibility.
- Preserve safe-area handling.
- Preserve keyboard behavior.
- Maintain a minimum 48dp interactive touch target.
- Respect 2x accessibility font scaling.
- Keep accessible labels and accessibility roles.
- Maintain existing test conventions.

If the project has tests that prohibit color literals outside the theme directory, preserve those tests.

---

## 15. Implementation Strategy

Work in phases.

Do not attempt to independently rewrite every screen without first building the design system.

### Phase 1: Audit

Inspect the existing project and identify the current implementation of all relevant themes, screens and reusable components.

### Phase 2: Foundation

Implement:

- Font loading.
- Typography tokens.
- Color palette.
- Shadow tokens.
- Notebook backgrounds.
- Paper surfaces.
- Shared paper components.

### Phase 3: Shared Components

Redesign:

- Buttons.
- Inputs.
- Memory cards.
- Mood chips.
- Calendar cells.
- Heatmap cells.
- Bottom sheets.
- Tab navigation.

### Phase 4: Primary Screens

Redesign:

1. Home.
2. Calendar.
3. Day detail.
4. Write memory.

These are the most important screens and should establish the visual language for the rest of the product.

### Phase 5: Remaining Screens

Redesign:

1. Photos.
2. Voice notes.
3. Place.
4. Search.
5. Year heatmap.
6. Settings.
7. Profile.
8. Onboarding.
9. Authentication.
10. Backup and export.

### Phase 6: Visual Polish

Add:

- Doodles.
- Scrapbook elements.
- Paper shadows.
- Micro-interactions.
- Empty states.
- Loading states.
- Error states.
- Final spacing and typography adjustments.

### Phase 7: Verification

Run:

- `npm run typecheck`
- `npm run lint`
- `npm test`

Fix regressions introduced by the redesign.

Check the main screens on Android, including small-screen layouts, keyboard interaction and scrolling.

---

## 16. Design Quality: What the Final Product Should Feel Like

The following qualities must guide every design decision.

**The app should feel:**

- Personal.
- Warm.
- Nostalgic.
- Playful.
- Slightly quirky.
- Creative.
- Minimal but expressive.
- Comfortable for long-term use.

**Avoid:**

- Generic SaaS dashboards.
- Excessive rounded cards.
- Glassmorphism.
- Neon colors.
- Heavy gradients.
- Excessive shadows.
- Excessive decorative stickers.
- Handwritten fonts for every functional UI element.
- Corporate stock illustrations.
- Unnecessary animations.
- Cluttered screens.

The final result should resemble a beautiful physical notebook filled with handwritten memories, Polaroid photographs, small doodles, colorful annotations and personal stories.

---

## 17. Definition of Done

The redesign is complete only when:

1. Every major screen uses the new visual system.
2. The paper background feels consistent throughout the application.
3. All four font roles are implemented correctly, including safe fallbacks.
4. The journal font can be selected and persisted.
5. Photos look like physical prints.
6. Calendar interactions remain clear and usable.
7. Shared components follow consistent design tokens.
8. Light and dark themes work.
9. All existing backend and local-storage functionality continues working.
10. TypeScript, lint and relevant tests pass.

## Final Instruction

Do not stop after creating a design document or modifying the Home screen.

Actually implement the redesign in the existing codebase.

Before making changes, understand the code. Then establish the design system, transform shared components, and systematically apply the new visual language across all screens.

Prioritize design consistency, usability, performance and preservation of existing functionality.

**The goal is to make the application feel like a real personal notebook that happens to have the capabilities of a modern digital memory application.**
