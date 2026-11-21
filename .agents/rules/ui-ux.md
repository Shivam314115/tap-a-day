# UI and UX principles

- Tone: calm, warm, private. Short, gentle, second-person copy. Never guilt ("You missed...", "Don't break your streak"). Missed days show "Welcome back".
- Capture in under 30 seconds: Home to saved memory in at most three taps. Autosave drafts. A single line plus a photo is a complete memory.
- One primary action per screen. The Add (+) button is always reachable one-handed.
- Every screen has loading, empty, error and offline states with a single calm line and one action.
- Accessibility: touch targets at least 48dp (44dp for calendar cells with 8dp gaps), semantic labels on icon buttons, calendar and heat-map cells, text scaling to 200% without clipping, contrast AA.
- Color is never the only signal. Moods use color + glyph + label.
- Motion is short (180-240ms) and respects reduced motion.
- Notifications: at most one per day, at the user's chosen time; each type has its own toggle.
- Upgrade prompts are soft, one line, and never block viewing or exporting existing content.
- All visual values come from `src/theme/`. See docs/design/DESIGN_TOKENS.md.
