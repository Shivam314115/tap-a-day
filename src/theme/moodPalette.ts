export type MoodType =
  | 'happy'
  | 'calm'
  | 'excited'
  | 'grateful'
  | 'tired'
  | 'sad'
  | 'anxious'
  | 'loved';

export interface MoodToken {
  id: MoodType;
  label: string;
  glyph: 'smile' | 'wave' | 'spark' | 'leaf' | 'moon' | 'drop' | 'swirl' | 'heart';
  light: {
    fill: string;
    foreground: string;
  };
  dark: {
    fill: string;
    foreground: string;
  };
}

export const moodPalette: Record<MoodType, MoodToken> = {
  happy: {
    id: 'happy',
    label: 'Happy',
    glyph: 'smile',
    light: { fill: '#F6C453', foreground: '#1E1B18' },
    dark: { fill: '#E0AE3C', foreground: '#121110' },
  },
  calm: {
    id: 'calm',
    label: 'Calm',
    glyph: 'wave',
    light: { fill: '#7CBFCF', foreground: '#1E1B18' },
    dark: { fill: '#5AA3B4', foreground: '#121110' },
  },
  excited: {
    id: 'excited',
    label: 'Excited',
    glyph: 'spark',
    light: { fill: '#F28B5B', foreground: '#1E1B18' },
    dark: { fill: '#E0703F', foreground: '#121110' },
  },
  grateful: {
    id: 'grateful',
    label: 'Grateful',
    glyph: 'leaf',
    light: { fill: '#8DC48A', foreground: '#1E1B18' },
    dark: { fill: '#6FAE6C', foreground: '#121110' },
  },
  tired: {
    id: 'tired',
    label: 'Tired',
    glyph: 'moon',
    light: { fill: '#A4A8BC', foreground: '#1E1B18' },
    dark: { fill: '#868AA0', foreground: '#121110' },
  },
  sad: {
    id: 'sad',
    label: 'Sad',
    glyph: 'drop',
    light: { fill: '#6A8CC0', foreground: '#1E1B18' },
    dark: { fill: '#5675AB', foreground: '#FFFFFF' },
  },
  anxious: {
    id: 'anxious',
    label: 'Anxious',
    glyph: 'swirl',
    light: { fill: '#AE92CF', foreground: '#1E1B18' },
    dark: { fill: '#9577BA', foreground: '#121110' },
  },
  loved: {
    id: 'loved',
    label: 'Loved',
    glyph: 'heart',
    light: { fill: '#EC7B97', foreground: '#1E1B18' },
    dark: { fill: '#D9627F', foreground: '#121110' },
  },
} as const;

export const MOOD_KEYS: MoodType[] = [
  'happy',
  'calm',
  'excited',
  'grateful',
  'tired',
  'sad',
  'anxious',
  'loved',
];
