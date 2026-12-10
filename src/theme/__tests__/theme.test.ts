import {
  colors,
  moodPalette,
  MOOD_KEYS,
  heatmapPalette,
  getHeatmapLevel,
  typography,
  spacing,
  radii,
  shadows,
  motion,
  lightTheme,
  darkTheme,
} from '../index';

describe('Theme Design Tokens (Illustrated Notebook)', () => {
  it('colors match warm paper light and charcoal night-notebook dark specifications', () => {
    expect(colors.light.background).toBe('#F3F0E6');
    expect(colors.light.notebook.paper).toBe('#F3F0E6');
    expect(colors.light.notebook.paperRaised).toBe('#EAE7DC');
    expect(colors.light.notebook.notebookBlue).toBe('#BCD6DA');
    expect(colors.light.notebook.marginPink).toBe('#EE8BA9');
    expect(colors.light.notebook.violet).toBe('#704CB0');
    expect(colors.light.primary).toBe('#C81E64');

    expect(colors.dark.background).toBe('#1C1B19');
    expect(colors.dark.surface).toBe('#242220');
    expect(colors.dark.primary).toBe('#F279A6');
  });

  it('moodPalette defines all 8 moods with valid glyphs, fills, and labels', () => {
    expect(MOOD_KEYS).toHaveLength(8);
    for (const key of MOOD_KEYS) {
      const token = moodPalette[key];
      expect(token.id).toBe(key);
      expect(token.label).toBeTruthy();
      expect(token.glyph).toBeTruthy();
      expect(token.light.fill).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(token.dark.fill).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(token.light.foreground).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(token.dark.foreground).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it('heatmapPalette defines 5 levels and getHeatmapLevel maps item count accurately', () => {
    expect(getHeatmapLevel(0)).toBe(0);
    expect(getHeatmapLevel(1)).toBe(1);
    expect(getHeatmapLevel(2)).toBe(2);
    expect(getHeatmapLevel(3)).toBe(2);
    expect(getHeatmapLevel(4)).toBe(3);
    expect(getHeatmapLevel(6)).toBe(3);
    expect(getHeatmapLevel(7)).toBe(4);
    expect(getHeatmapLevel(100)).toBe(4);

    expect(heatmapPalette[0].light).toBe('#EAE7DC');
    expect(heatmapPalette[4].light).toBe('#704CB0');
    expect(heatmapPalette[0].dark).toBe('#2A2825');
    expect(heatmapPalette[4].dark).toBe('#9A7FD1');
  });

  it('typography, spacing, radii, and shadows match notebook token specifications', () => {
    expect(typography.displayL.fontSize).toBe(32);
    expect(typography.body.fontSize).toBe(16);
    expect(typography.storyBody.fontSize).toBe(17);
    expect(typography.handwritten.lineHeight).toBe(28);

    expect(spacing.minTouchTarget).toBe(48);
    expect(spacing.calendarCellSize).toBe(44);
    expect(spacing.screenPadding).toBe(20);

    expect(radii.sm).toBe(4);
    expect(radii.md).toBe(6);
    expect(radii.full).toBe(9999);

    expect(shadows.paper.elevation).toBe(1);
    expect(shadows.raised.elevation).toBe(3);
    expect(shadows.sheet.elevation).toBe(8);

    expect(motion.duration.instant).toBe(100);
    expect(motion.duration.fast).toBe(150);
    expect(motion.duration.normal).toBe(220);
    expect(motion.duration.deliberate).toBe(300);
    expect(motion.duration.expressive).toBe(400);
    expect(motion.duration.pageTransition).toBe(320);
  });

  it('lightTheme and darkTheme assemble all token domains', () => {
    expect(lightTheme.isDark).toBe(false);
    expect(darkTheme.isDark).toBe(true);

    expect(lightTheme.moods.happy.fill).toBe('#F6C453');
    expect(darkTheme.moods.happy.fill).toBe('#E0AE3C');

    expect(lightTheme.heatmap[0]).toBe('#EAE7DC');
    expect(darkTheme.heatmap[0]).toBe('#2A2825');
  });
});
