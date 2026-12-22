import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fonts, NOTEBOOK_LINE_HEIGHT } from './typography';
import { useTheme } from './useTheme';

export type JournalFontId =
  | 'indie_flower'
  | 'shadows_into_light'
  | 'dawning_of_a_new_day'
  | 'lora_editorial'
  | 'typewriter_mono'
  | 'inter_clean';

export type PenTipId = 'fine' | 'gel' | 'marker' | 'highlighter';
export type InkColorId = 'black' | 'blue' | 'pink' | 'violet' | 'green' | 'sepia';

export interface JournalFontOption {
  id: JournalFontId;
  label: string;
  personality: string;
  sampleText: string;
  fontFamily: string;
  boldFontFamily?: string;
  italicFontFamily?: string;
  boldItalicFontFamily?: string;
  supportsSystemBold?: boolean;
  supportsSystemItalic?: boolean;
  fontSize: number;
  lineHeight: number;
  baselineOffset: number;
}

export interface PenTipOption {
  id: PenTipId;
  label: string;
  fontSizeDelta: number;
  letterSpacing: number;
  strokeWidth: number;
  strokeOpacity: number;
  inkOpacity: number;
  textShadowRadius: number;
  highlightBand: boolean;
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
    label: 'Dawning',
    personality: 'Flowing cursive',
    sampleText: 'Today felt warm...',
    fontFamily: fonts.handwrittenCursive,
    fontSize: 21,
    lineHeight: NOTEBOOK_LINE_HEIGHT,
    baselineOffset: 6,
  },
  {
    id: 'lora_editorial',
    label: 'Lora Editorial',
    personality: 'Magazine serif',
    sampleText: 'A chapter worth keeping',
    fontFamily: fonts.editorial,
    boldFontFamily: fonts.editorialBold,
    italicFontFamily: fonts.editorialItalic,
    boldItalicFontFamily: fonts.editorialBoldItalic,
    fontSize: 17,
    lineHeight: NOTEBOOK_LINE_HEIGHT,
    baselineOffset: 4,
  },
  {
    id: 'typewriter_mono',
    label: 'Typewriter',
    personality: 'Retro letterpress',
    sampleText: 'ISSUE NO. 001',
    fontFamily: fonts.typewriter,
    supportsSystemBold: true,
    supportsSystemItalic: true,
    fontSize: 15,
    lineHeight: NOTEBOOK_LINE_HEIGHT,
    baselineOffset: 4,
  },
  {
    id: 'inter_clean',
    label: 'Inter Clean',
    personality: 'Modern crisp sans',
    sampleText: 'Clear & structured',
    fontFamily: fonts.clean,
    boldFontFamily: fonts.cleanBold,
    italicFontFamily: fonts.cleanItalic,
    fontSize: 16,
    lineHeight: NOTEBOOK_LINE_HEIGHT,
    baselineOffset: 4,
  },
];

export const PEN_TIP_OPTIONS: PenTipOption[] = [
  {
    id: 'fine',
    label: 'Fine',
    fontSizeDelta: -1,
    letterSpacing: 0.15,
    strokeWidth: 1.6,
    strokeOpacity: 0.94,
    inkOpacity: 0.88,
    textShadowRadius: 0,
    highlightBand: false,
  },
  {
    id: 'gel',
    label: 'Gel',
    fontSizeDelta: 0,
    letterSpacing: 0.35,
    strokeWidth: 2.8,
    strokeOpacity: 1,
    inkOpacity: 1,
    textShadowRadius: 0.5,
    highlightBand: false,
  },
  {
    id: 'marker',
    label: 'Felt',
    fontSizeDelta: 2,
    letterSpacing: 0.65,
    strokeWidth: 5.2,
    strokeOpacity: 0.88,
    inkOpacity: 0.94,
    textShadowRadius: 1.6,
    highlightBand: false,
  },
  {
    id: 'highlighter',
    label: 'Highlight',
    fontSizeDelta: 1,
    letterSpacing: 0.4,
    strokeWidth: 12,
    strokeOpacity: 0.36,
    inkOpacity: 0.98,
    textShadowRadius: 0,
    highlightBand: true,
  },
];

export function resolveJournalFontFace(
  fontId: JournalFontId,
  bold?: boolean,
  italic?: boolean
): {
  fontFamily: string;
  fontWeight?: '700';
  fontStyle?: 'italic';
  emulateBold?: boolean;
  emulateItalic?: boolean;
} {
  const opt = getJournalFontOption(fontId);
  if (bold && italic && opt.boldItalicFontFamily) {
    return { fontFamily: opt.boldItalicFontFamily };
  }
  if (bold && opt.boldFontFamily) {
    return { fontFamily: opt.boldFontFamily };
  }
  if (italic && opt.italicFontFamily) {
    return { fontFamily: opt.italicFontFamily };
  }
  return {
    fontFamily: opt.fontFamily,
    fontWeight: bold && opt.supportsSystemBold ? '700' : undefined,
    fontStyle: italic && opt.supportsSystemItalic ? 'italic' : undefined,
    emulateBold: Boolean(bold && !opt.boldFontFamily && !opt.supportsSystemBold),
    emulateItalic: Boolean(italic && !opt.italicFontFamily && !opt.supportsSystemItalic),
  };
}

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
  journalFontId: 'lora_editorial',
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
        savedFont === 'dawning_of_a_new_day' ||
        savedFont === 'lora_editorial' ||
        savedFont === 'typewriter_mono' ||
        savedFont === 'inter_clean'
      ) {
        updates.journalFontId = savedFont;
      }
      if (
        savedPen === 'fine' ||
        savedPen === 'gel' ||
        savedPen === 'marker' ||
        savedPen === 'highlighter'
      ) {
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
