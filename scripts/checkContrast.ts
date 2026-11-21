import { moodPalette, MOOD_KEYS, MoodType } from '../src/theme/moodPalette';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return [r, g, b];
}

function channelLuminance(c: number): number {
  const srgb = c / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (
    0.2126 * channelLuminance(r) +
    0.7152 * channelLuminance(g) +
    0.0722 * channelLuminance(b)
  );
}

export function calculateContrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function evaluateMoodContrast() {
  const results: {
    mood: MoodType;
    mode: 'light' | 'dark';
    fill: string;
    foreground: string;
    contrast: number;
    passes: boolean;
  }[] = [];

  for (const mood of MOOD_KEYS) {
    const token = moodPalette[mood];

    // Light mode
    const lightRatio = calculateContrastRatio(token.light.fill, token.light.foreground);
    results.push({
      mood,
      mode: 'light',
      fill: token.light.fill,
      foreground: token.light.foreground,
      contrast: parseFloat(lightRatio.toFixed(2)),
      passes: lightRatio >= 4.5,
    });

    // Dark mode
    const darkRatio = calculateContrastRatio(token.dark.fill, token.dark.foreground);
    results.push({
      mood,
      mode: 'dark',
      fill: token.dark.fill,
      foreground: token.dark.foreground,
      contrast: parseFloat(darkRatio.toFixed(2)),
      passes: darkRatio >= 4.5,
    });
  }

  return results;
}

if (require.main === module) {
  const results = evaluateMoodContrast();
  console.log('| Mood | Mode | Fill | Foreground | Contrast | WCAG AA (>= 4.5) |');
  console.log('|---|---|---|---|---|---|');
  for (const r of results) {
    console.log(
      `| ${r.mood} | ${r.mode} | ${r.fill} | ${r.foreground} | ${r.contrast}:1 | ${
        r.passes ? 'PASS' : 'FAIL'
      } |`,
    );
  }
}
