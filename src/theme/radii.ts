export const radii = {
  heatmapCell: 3,
  sm: 8,
  md: 14,
  lg: 24,
  full: 9999,
} as const;

export type RadiiToken = keyof typeof radii;
