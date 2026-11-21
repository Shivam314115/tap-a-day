export const motion = {
  duration: {
    instant: 0,
    fast: 180,
    normal: 240,
    pulse: 400,
  },
  easing: {
    easeOut: 'ease-out',
  },
} as const;

export type MotionToken = typeof motion;
