---
description: Check changed screens against the design system
---
# Design review

1. List the screens and components changed since the last commit.
2. Compare each against `docs/DESIGN_SYSTEM.md` and `docs/design/DESIGN_TOKENS.md`.
3. Grep for hex literals, raw font names and magic spacing numbers outside `src/theme/`.
4. Check mood usage: color + glyph, and mood colors only where allowed.
5. Check light and dark mode, 2.0x text scale, touch targets at least 48dp, and semantic labels.
6. Check copy tone: no guilt, no shaming, short and gentle.
7. Report findings and fix token violations. Ask before changing layout.
