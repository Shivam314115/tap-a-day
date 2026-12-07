---
description: Check changed screens against the Paper Notebook design system
---
# Design review

1. List screens and components modified in the current task.
2. Verify tokens and styles against `docs/DESIGN_SYSTEM.md` and `docs/design/DESIGN_TOKENS.md`.
3. Verify `noHexOutsideTheme.test.ts` and `contrast.test.ts` pass (zero hex literals outside `src/theme/`, zero `fontWeight: 'bold'` on 400-weight handwriting fonts).
4. Check mood representation (color + glyph + label), light/dark themes, `200%` text scaling, and `>= 48dp` primary touch targets.
5. Check copy tone (calm, local-first accurate, no guilt language).
