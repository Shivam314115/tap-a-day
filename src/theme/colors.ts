export interface InkColorPalette {
  black: string;
  blue: string;
  pink: string;
  violet: string;
  green: string;
  sepia: string;
}

export interface NotebookPalette {
  paper: string;
  paperRaised: string;
  polaroidFrame: string;
  ink: string;
  inkMuted: string;
  notebookBlue: string;
  marginPink: string;
  accentPink: string;
  violet: string;
  highlight: string;
  highlightInk: string;
  softGreen: string;
  tapePeach: string;
  grainDot: string;
  inkColors: InkColorPalette;
}

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceVariant: string;
  onSurface: string;
  onSurfaceMuted: string;
  outline: string;
  inkOutline: string;
  primary: string;
  onPrimary: string;
  danger: string;
  backdrop: string;
  notebook: NotebookPalette;
}

export const colors: { light: ThemeColors; dark: ThemeColors } = {
  light: {
    background: '#F3F0E6',
    surface: '#FAF8F2',
    surfaceVariant: '#EAE7DC',
    onSurface: '#191919',
    onSurfaceMuted: '#5E5B54',
    outline: '#D3CEC0',
    inkOutline: '#191919',
    primary: '#C81E64',
    onPrimary: '#FFFFFF',
    danger: '#B82D2D',
    backdrop: 'rgba(25, 25, 25, 0.42)',
    notebook: {
      paper: '#F3F0E6',
      paperRaised: '#EAE7DC',
      polaroidFrame: '#FDFCF8',
      ink: '#191919',
      inkMuted: '#77746D',
      notebookBlue: '#BCD6DA',
      marginPink: '#EE8BA9',
      accentPink: '#C81E64',
      violet: '#704CB0',
      highlight: '#F4D987',
      highlightInk: '#191919',
      softGreen: '#B3CDB9',
      tapePeach: '#EAB69A',
      grainDot: '#191919',
      inkColors: {
        black: '#191919',
        blue: '#1E4D8C',
        pink: '#C81E64',
        violet: '#704CB0',
        green: '#256046',
        sepia: '#734222',
      },
    },
  },
  dark: {
    background: '#1C1B19',
    surface: '#242220',
    surfaceVariant: '#2E2B28',
    onSurface: '#EAE6DC',
    onSurfaceMuted: '#A8A399',
    outline: '#4A4640',
    inkOutline: '#C8C2B6',
    primary: '#F279A6',
    onPrimary: '#191919',
    danger: '#E57373',
    backdrop: 'rgba(0, 0, 0, 0.65)',
    notebook: {
      paper: '#1C1B19',
      paperRaised: '#2E2B28',
      polaroidFrame: '#2A2825',
      ink: '#EAE6DC',
      inkMuted: '#A8A399',
      notebookBlue: '#2D3D42',
      marginPink: '#A85872',
      accentPink: '#F279A6',
      violet: '#9A7FD1',
      highlight: '#D9BE6A',
      highlightInk: '#191919',
      softGreen: '#6C8E75',
      tapePeach: '#A97B62',
      grainDot: '#EAE6DC',
      inkColors: {
        black: '#EAE6DC',
        blue: '#7FB3F5',
        pink: '#F279A6',
        violet: '#B79CED',
        green: '#83C5A3',
        sepia: '#D9A782',
      },
    },
  },
} as const;
