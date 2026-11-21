import {
  colors,
  moodPalette,
  MOOD_KEYS,
  heatmapPalette,
  getHeatmapLevel,
  typography,
  spacing,
  radii,
  motion,
  lightTheme,
  darkTheme,
} from '../index';

describe('Theme Design Tokens', () => {
  it('colors match light and dark surface specifications', () => {
    expect(colors.light.background).toBe('#FBF8F3');
    expect(colors.light.surface).toBe('#FFFFFF');
    expect(colors.light.primary).toBe('#3E7C74');
    expect(colors.dark.background).toBe('#121110');
    expect(colors.dark.surface).toBe('#1C1A18');
    expect(colors.dark.primary).toBe('#6FD0C0');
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

    expect(heatmapPalette[0].light).toBe('#EEF0F2');
    expect(heatmapPalette[4].light).toBe('#2E8B7E');
    expect(heatmapPalette[0].dark).toBe('#1F2326');
    expect(heatmapPalette[4].dark).toBe('#6FD0C0');
  });

  it('typography and spacing match design token specifications', () => {
    expect(typography.displayL.fontSize).toBe(32);
    expect(typography.body.fontSize).toBe(16);
    expect(typography.storyBody.fontSize).toBe(17);

    expect(spacing.minTouchTarget).toBe(48);
    expect(spacing.calendarCellSize).toBe(44);
    expect(spacing.screenPadding).toBe(20);

    expect(radii.sm).toBe(8);
    expect(radii.lg).toBe(24);
    expect(radii.full).toBe(9999);

    expect(motion.duration.fast).toBe(180);
    expect(motion.duration.normal).toBe(240);
  });

  it('lightTheme and darkTheme assemble all token domains', () => {
    expect(lightTheme.isDark).toBe(false);
    expect(darkTheme.isDark).toBe(true);

    expect(lightTheme.moods.happy.fill).toBe('#F6C453');
    expect(darkTheme.moods.happy.fill).toBe('#E0AE3C');

    expect(lightTheme.heatmap[0]).toBe('#EEF0F2');
    expect(darkTheme.heatmap[0]).toBe('#1F2326');
  });
});
