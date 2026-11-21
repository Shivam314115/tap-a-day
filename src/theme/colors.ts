export interface ThemeColors {
  background: string;
  surface: string;
  surfaceVariant: string;
  onSurface: string;
  onSurfaceMuted: string;
  outline: string;
  primary: string;
  onPrimary: string;
  danger: string;
}

export const colors: { light: ThemeColors; dark: ThemeColors } = {
  light: {
    background: '#FBF8F3',
    surface: '#FFFFFF',
    surfaceVariant: '#F1ECE4',
    onSurface: '#1E1B18',
    onSurfaceMuted: '#6B645C',
    outline: '#DDD6CB',
    primary: '#3E7C74',
    onPrimary: '#FFFFFF',
    danger: '#B3402F',
  },
  dark: {
    background: '#121110',
    surface: '#1C1A18',
    surfaceVariant: '#262321',
    onSurface: '#F2EEE8',
    onSurfaceMuted: '#A39B91',
    outline: '#3A3632',
    primary: '#6FD0C0',
    onPrimary: '#0E1F1C',
    danger: '#E07A6A',
  },
} as const;
