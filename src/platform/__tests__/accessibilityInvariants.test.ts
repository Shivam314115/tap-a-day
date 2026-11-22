import { spacing } from '@/src/theme/spacing';
import { colors } from '@/src/theme/colors';
import { moodPalette, MoodType } from '@/src/theme/moodPalette';

describe('Accessibility Invariants (T13.2)', () => {
  describe('Minimum Touch Target Dimensions', () => {
    it('guarantees minTouchTarget is at least 48dp according to WCAG 2.5.5', () => {
      expect(spacing.minTouchTarget).toBeGreaterThanOrEqual(48);
    });
  });

  describe('WCAG AA Contrast Invariants across Themes', () => {
    // Relative luminance calculation per WCAG 2.1
    function getLuminance(hex: string): number {
      const clean = hex.replace('#', '');
      const r = parseInt(clean.substring(0, 2), 16) / 255;
      const g = parseInt(clean.substring(2, 4), 16) / 255;
      const b = parseInt(clean.substring(4, 6), 16) / 255;

      const toLinear = (c: number) =>
        c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

      return (
        0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
      );
    }

    function getContrastRatio(hex1: string, hex2: string): number {
      const lum1 = getLuminance(hex1);
      const lum2 = getLuminance(hex2);
      const bright = Math.max(lum1, lum2);
      const dark = Math.min(lum1, lum2);
      return (bright + 0.05) / (dark + 0.05);
    }

    it('ensures primary buttons in light theme meet or exceed 4.5:1 contrast', () => {
      const ratio = getContrastRatio(
        colors.light.primary,
        colors.light.onPrimary,
      );
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('ensures primary buttons in dark theme meet or exceed 4.5:1 contrast', () => {
      const ratio = getContrastRatio(
        colors.dark.primary,
        colors.dark.onPrimary,
      );
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('ensures all 16 mood chips meet or exceed 4.5:1 contrast in both light and dark mode', () => {
      const moodKeys = Object.keys(moodPalette) as MoodType[];

      for (const mood of moodKeys) {
        // Light theme
        const lightRatio = getContrastRatio(
          moodPalette[mood].light.fill,
          moodPalette[mood].light.foreground,
        );
        expect(lightRatio).toBeGreaterThanOrEqual(4.5);

        // Dark theme
        const darkRatio = getContrastRatio(
          moodPalette[mood].dark.fill,
          moodPalette[mood].dark.foreground,
        );
        expect(darkRatio).toBeGreaterThanOrEqual(4.5);
      }
    });
  });
});
