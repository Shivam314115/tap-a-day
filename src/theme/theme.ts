import { colors, ThemeColors } from './colors';
import { moodPalette, MoodType, MoodToken } from './moodPalette';
import { heatmapPalette, HeatmapLevel, HeatmapLevelToken } from './heatmapPalette';
import { typography, fonts } from './typography';
import { spacing } from './spacing';
import { radii } from './radii';
import { shadows } from './shadows';
import { motion } from './motion';

export interface Theme {
  isDark: boolean;
  colors: ThemeColors;
  moods: Record<MoodType, { fill: string; foreground: string; glyph: MoodToken['glyph']; label: string }>;
  heatmap: Record<HeatmapLevel, string>;
  typography: typeof typography;
  fonts: typeof fonts;
  spacing: typeof spacing;
  radii: typeof radii;
  shadows: typeof shadows;
  motion: typeof motion;
}

function buildMoods(isDark: boolean) {
  const result: Theme['moods'] = {} as Theme['moods'];
  for (const key of Object.keys(moodPalette) as MoodType[]) {
    const token = moodPalette[key];
    const mode = isDark ? token.dark : token.light;
    result[key] = {
      fill: mode.fill,
      foreground: mode.foreground,
      glyph: token.glyph,
      label: token.label,
    };
  }
  return result;
}

function buildHeatmap(isDark: boolean) {
  const result: Record<HeatmapLevel, string> = {} as Record<HeatmapLevel, string>;
  for (const level of [0, 1, 2, 3, 4] as HeatmapLevel[]) {
    const token: HeatmapLevelToken = heatmapPalette[level];
    result[level] = isDark ? token.dark : token.light;
  }
  return result;
}

export const lightTheme: Theme = {
  isDark: false,
  colors: colors.light,
  moods: buildMoods(false),
  heatmap: buildHeatmap(false),
  typography,
  fonts,
  spacing,
  radii,
  shadows,
  motion,
};

export const darkTheme: Theme = {
  isDark: true,
  colors: colors.dark,
  moods: buildMoods(true),
  heatmap: buildHeatmap(true),
  typography,
  fonts,
  spacing,
  radii,
  shadows,
  motion,
};
