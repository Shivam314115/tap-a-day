import { ViewStyle } from 'react-native';

export const shadows = {
  none: {} as ViewStyle,
  paper: {
    shadowColor: '#191919',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  } as ViewStyle,
  raised: {
    shadowColor: '#191919',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    elevation: 3,
  } as ViewStyle,
  polaroid: {
    shadowColor: '#191919',
    shadowOffset: { width: 1, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 3,
  } as ViewStyle,
  sheet: {
    shadowColor: '#191919',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 8,
  } as ViewStyle,
} as const;

export type ShadowToken = keyof typeof shadows;
