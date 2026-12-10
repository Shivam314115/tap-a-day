import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fonts, NOTEBOOK_LINE_HEIGHT } from './typography';
import { useTheme } from './useTheme';

export type JournalFontId =
  | 'indie_flower'
  | 'shadows_into_light'
  | 'dawning_of_a_new_day';

export type PenTipId = 'fine' | 'gel' | 'marker';
export type InkColorId = 'black' | 'blue' | 'pink' | 'violet' | 'green' | 'sepia';

export interface JournalFontOption {
  id: JournalFontId;
  label: string;
  personality: string;
  sampleText: string;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  baselineOffset: number;
}

export interface PenTipOption {
  id: PenTipId;
  label: string;
  fontSizeDelta: number;
  letterSpacing: number;
}

export interface InkColorOption {
  id: InkColorId;
  label: string;
}

export const JOURNAL_FONT_STORAGE_KEY = 'tap_a_day_journal_font';
export const JOURNAL_PEN_STORAGE_KEY = 'tap_a_day_journal_pen_tip';
export const JOURNAL_INK_STORAGE_KEY = 'tap_a_day_journal_ink_color';

export const JOURNAL_FONT_OPTIONS: JournalFontOption[] = [
  {
    id: 'indie_flower',
    label: 'Indie Flower',
    personality: 'Friendly & casual',
    sampleText: 'Today felt warm...',
    fontFamily: fonts.handwritten,
    fontSize: 18,
    lineHeight: NOTEBOOK_LINE_HEIGHT,
    baselineOffset: 4,
  },
  {
    id: 'shadows_into_light',
    label: 'Shadows Into Light',
    personality: 'Neat & delicate',
    sampleText: 'Today felt warm...',
    fontFamily: fonts.handwrittenNeat,
    fontSize: 18,
    lineHeight: NOTEBOOK_LINE_HEIGHT,
    baselineOffset: 4,
  },
  {
    id: 'dawning_of_a_new_day',
    label: 'Dawning of a New Day',
    personality: 'Flowing cursive',
    sampleText: 'Today felt warm...',
    fontFamily: fonts.handwrittenCursive,
    fontSize: 21,
    lineHeight: NOTEBOOK_LINE_HEIGHT,
    baselineOffset: 6,
  },
];

export const PEN_TIP_OPTIONS: PenTipOption[] = [
  { id: 'fine', label: 'Fine', fontSizeDelta: -1, letterSpacing: 0.2 },
  { id: 'gel', label: 'Gel', fontSizeDelta: 0, letterSpacing: 0.4 },
  { id: 'marker', label: 'Felt', fontSizeDelta: 2, letterSpacing: 0.6 },
];

export const INK_COLOR_OPTIONS: InkColorOption[] = [
  { id: 'black', label: 'Black Ink' },
  { id: 'blue', label: 'Fountain Blue' },
  { id: 'pink', label: 'Rose Pink' },
  { id: 'violet', label: 'Plum Violet' },
  { id: 'green', label: 'Forest Green' },
  { id: 'sepia', label: 'Warm Sepia' },
];

export function getJournalFontOption(fontId: JournalFontId): JournalFontOption {
  return (
    JOURNAL_FONT_OPTIONS.find((opt) => opt.id === fontId) ??
    JOURNAL_FONT_OPTIONS[0]
  );
}

export function getPenTipOption(penTipId: PenTipId): PenTipOption {
  return (
    PEN_TIP_OPTIONS.find((opt) => opt.id === penTipId) ?? PEN_TIP_OPTIONS[1]
  );
}

interface JournalFontState {
  journalFontId: JournalFontId;
  penTipId: PenTipId;
  inkColorId: InkColorId;
  isHydrated: boolean;
  initializeJournalFont: () => Promise<void>;
  setJournalFont: (fontId: JournalFontId) => Promise<void>;
  setPenTip: (penTipId: PenTipId) => Promise<void>;
  setInkColor: (inkColorId: InkColorId) => Promise<void>;
}

export const useJournalFontStore = create<JournalFontState>((set, get) => ({
  journalFontId: 'indie_flower',
  penTipId: 'gel',
  inkColorId: 'black',
  isHydrated: false,

  initializeJournalFont: async () => {
    if (get().isHydrated) return;
    try {
      const [savedFont, savedPen, savedInk] = await Promise.all([
        AsyncStorage.getItem(JOURNAL_FONT_STORAGE_KEY),
        AsyncStorage.getItem(JOURNAL_PEN_STORAGE_KEY),
        AsyncStorage.getItem(JOURNAL_INK_STORAGE_KEY),
      ]);

      const updates: Partial<JournalFontState> = { isHydrated: true };
      if (
        savedFont === 'indie_flower' ||
        savedFont === 'shadows_into_light' ||
        savedFont === 'dawning_of_a_new_day'
      ) {
        updates.journalFontId = savedFont;
      }
      if (savedPen === 'fine' || savedPen === 'gel' || savedPen === 'marker') {
        updates.penTipId = savedPen;
      }
      if (
        savedInk === 'black' ||
        savedInk === 'blue' ||
        savedInk === 'pink' ||
        savedInk === 'violet' ||
        savedInk === 'green' ||
        savedInk === 'sepia'
      ) {
        updates.inkColorId = savedInk;
      }
      set(updates);
      return;
    } catch {
      // Safe fallback to defaults
    }
    set({ isHydrated: true });
  },

  setJournalFont: async (fontId: JournalFontId) => {
    set({ journalFontId: fontId, isHydrated: true });
    try {
      await AsyncStorage.setItem(JOURNAL_FONT_STORAGE_KEY, fontId);
    } catch {
      // Ignore storage write errors
    }
  },

  setPenTip: async (penTipId: PenTipId) => {
    set({ penTipId, isHydrated: true });
    try {
      await AsyncStorage.setItem(JOURNAL_PEN_STORAGE_KEY, penTipId);
    } catch {
      // Ignore storage write errors
    }
  },

  setInkColor: async (inkColorId: InkColorId) => {
    set({ inkColorId, isHydrated: true });
    try {
      await AsyncStorage.setItem(JOURNAL_INK_STORAGE_KEY, inkColorId);
    } catch {
      // Ignore storage write errors
    }
  },
}));

export function useJournalFont(): JournalFontOption & {
  penTipId: PenTipId;
  penTip: PenTipOption;
  inkColorId: InkColorId;
  inkColor: string;
  setJournalFont: (fontId: JournalFontId) => Promise<void>;
  setPenTip: (penTipId: PenTipId) => Promise<void>;
  setInkColor: (inkColorId: InkColorId) => Promise<void>;
  options: JournalFontOption[];
  penTipOptions: PenTipOption[];
  inkColorOptions: InkColorOption[];
} {
  const theme = useTheme();
  const journalFontId = useJournalFontStore((s) => s.journalFontId);
  const penTipId = useJournalFontStore((s) => s.penTipId);
  const inkColorId = useJournalFontStore((s) => s.inkColorId);
  const setJournalFont = useJournalFontStore((s) => s.setJournalFont);
  const setPenTip = useJournalFontStore((s) => s.setPenTip);
  const setInkColor = useJournalFontStore((s) => s.setInkColor);

  const option = getJournalFontOption(journalFontId);
  const penTip = getPenTipOption(penTipId);
  const inkColor = theme.colors.notebook.inkColors[inkColorId] || theme.colors.onSurface;

  return {
    ...option,
    fontSize: option.fontSize + penTip.fontSizeDelta,
    penTipId,
    penTip,
    inkColorId,
    inkColor,
    setJournalFont,
    setPenTip,
    setInkColor,
    options: JOURNAL_FONT_OPTIONS,
    penTipOptions: PEN_TIP_OPTIONS,
    inkColorOptions: INK_COLOR_OPTIONS,
  };
}
