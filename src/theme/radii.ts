export const radii = {
  heatmapCell: 2,
  sm: 4,
  md: 6,
  lg: 8,
  full: 9999,
} as const;

export type RadiiToken = keyof typeof radii;
