export const spacing = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  screenPadding: 20,
  minTouchTarget: 48,
  calendarCellSize: 44,
  calendarCellGap: 8,
} as const;

export type SpacingToken = keyof typeof spacing;
