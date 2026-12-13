export const fonts = {
  ui: 'DMSans_400Regular',
  uiMedium: 'DMSans_500Medium',
  uiSemiBold: 'DMSans_600SemiBold',
  uiBold: 'DMSans_700Bold',
  handwritten: 'IndieFlower_400Regular',
  handwrittenNeat: 'ShadowsIntoLight_400Regular',
  handwrittenCursive: 'DawningofaNewDay_400Regular',
  editorial: 'Lora_400Regular',
  editorialBold: 'Lora_700Bold',
  editorialItalic: 'Lora_400Regular_Italic',
  editorialBoldItalic: 'Lora_700Bold_Italic',
  clean: 'Inter_400Regular',
  cleanBold: 'Inter_700Bold',
  cleanItalic: 'Inter_400Regular_Italic',
  typewriter: 'monospace',
} as const;

export const NOTEBOOK_LINE_HEIGHT = 28;

export const typography = {
  displayL: {
    fontFamily: fonts.uiBold,
    fontSize: 32,
    lineHeight: 40,
  },
  headline: {
    fontFamily: fonts.uiSemiBold,
    fontSize: 24,
    lineHeight: 32,
  },
  title: {
    fontFamily: fonts.uiSemiBold,
    fontSize: 18,
    lineHeight: 26,
  },
  body: {
    fontFamily: fonts.ui,
    fontSize: 16,
    lineHeight: 24,
  },
  bodyMedium: {
    fontFamily: fonts.uiMedium,
    fontSize: 16,
    lineHeight: 24,
  },
  label: {
    fontFamily: fonts.uiMedium,
    fontSize: 13,
    lineHeight: 18,
  },
  handwritten: {
    fontFamily: fonts.handwritten,
    fontSize: 18,
    lineHeight: NOTEBOOK_LINE_HEIGHT,
  },
  handwrittenNeat: {
    fontFamily: fonts.handwrittenNeat,
    fontSize: 17,
    lineHeight: 24,
  },
  handwrittenTitle: {
    fontFamily: fonts.handwrittenCursive,
    fontSize: 28,
    lineHeight: 36,
  },
  storyBody: {
    fontFamily: fonts.handwritten,
    fontSize: 17,
    lineHeight: NOTEBOOK_LINE_HEIGHT,
  },
  storyTitle: {
    fontFamily: fonts.handwrittenCursive,
    fontSize: 28,
    lineHeight: 36,
  },
} as const;

export type TypographyToken = keyof typeof typography;
