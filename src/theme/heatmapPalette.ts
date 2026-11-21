export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;

export interface HeatmapLevelToken {
  level: HeatmapLevel;
  minItems: number;
  maxItems: number | null;
  light: string;
  dark: string;
}

export const heatmapPalette: Record<HeatmapLevel, HeatmapLevelToken> = {
  0: {
    level: 0,
    minItems: 0,
    maxItems: 0,
    light: '#EEF0F2',
    dark: '#1F2326',
  },
  1: {
    level: 1,
    minItems: 1,
    maxItems: 1,
    light: '#CDE6E1',
    dark: '#1F4A44',
  },
  2: {
    level: 2,
    minItems: 2,
    maxItems: 3,
    light: '#9BD0C6',
    dark: '#2A6F66',
  },
  3: {
    level: 3,
    minItems: 4,
    maxItems: 6,
    light: '#5DB3A5',
    dark: '#3C9A8C',
  },
  4: {
    level: 4,
    minItems: 7,
    maxItems: null,
    light: '#2E8B7E',
    dark: '#6FD0C0',
  },
} as const;

export function getHeatmapLevel(count: number): HeatmapLevel {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}
