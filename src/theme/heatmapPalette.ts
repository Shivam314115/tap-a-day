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
    light: '#EAE7DC',
    dark: '#2A2825',
  },
  1: {
    level: 1,
    minItems: 1,
    maxItems: 1,
    light: '#E6D6E8',
    dark: '#3D324A',
  },
  2: {
    level: 2,
    minItems: 2,
    maxItems: 3,
    light: '#C8AEE0',
    dark: '#5A4575',
  },
  3: {
    level: 3,
    minItems: 4,
    maxItems: 6,
    light: '#9774C8',
    dark: '#7A5EA8',
  },
  4: {
    level: 4,
    minItems: 7,
    maxItems: null,
    light: '#704CB0',
    dark: '#9A7FD1',
  },
} as const;

export function getHeatmapLevel(count: number): HeatmapLevel {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}
