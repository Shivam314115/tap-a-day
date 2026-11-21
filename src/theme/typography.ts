export const fonts = {
  ui: 'Inter',
  uiMedium: 'Inter-Medium',
  uiSemiBold: 'Inter-SemiBold',
  uiBold: 'Inter-Bold',
  reading: 'Lora',
  readingItalic: 'Lora-Italic',
  readingBold: 'Lora-Bold',
} as const;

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
  storyBody: {
    fontFamily: fonts.reading,
    fontSize: 17,
    lineHeight: 27,
  },
  storyTitle: {
    fontFamily: fonts.readingBold,
    fontSize: 22,
    lineHeight: 30,
  },
} as const;

export type TypographyToken = keyof typeof typography;
