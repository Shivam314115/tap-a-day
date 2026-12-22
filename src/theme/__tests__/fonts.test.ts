import { fontMap, JOURNAL_FONT_OPTIONS, useJournalFontStore } from '../index';

describe('Font Bundling & Journal Font Preference', () => {
  it('bundles DM Sans UI weights and all three handwriting fonts locally', () => {
    expect(fontMap.DMSans_400Regular).toBeDefined();
    expect(fontMap.DMSans_500Medium).toBeDefined();
    expect(fontMap.DMSans_600SemiBold).toBeDefined();
    expect(fontMap.DMSans_700Bold).toBeDefined();

    expect(fontMap.IndieFlower_400Regular).toBeDefined();
    expect(fontMap.ShadowsIntoLight_400Regular).toBeDefined();
    expect(fontMap.DawningofaNewDay_400Regular).toBeDefined();
    expect(fontMap.Lora_400Regular).toBeDefined();
    expect(fontMap.Lora_700Bold).toBeDefined();
    expect(fontMap.Lora_400Regular_Italic).toBeDefined();
    expect(fontMap.Inter_400Regular).toBeDefined();
    expect(fontMap.Inter_700Bold).toBeDefined();
  });

  it('defaults to Lora Editorial and persists selected journal font', async () => {
    expect(JOURNAL_FONT_OPTIONS).toHaveLength(6);
    expect(useJournalFontStore.getState().journalFontId).toBe('lora_editorial');

    await useJournalFontStore.getState().setJournalFont('shadows_into_light');
    expect(useJournalFontStore.getState().journalFontId).toBe('shadows_into_light');

    // Reset state and re-hydrate from AsyncStorage
    useJournalFontStore.setState({ journalFontId: 'lora_editorial', isHydrated: false });
    await useJournalFontStore.getState().initializeJournalFont();
    expect(useJournalFontStore.getState().journalFontId).toBe('shadows_into_light');

    // Reset back to default for downstream tests
    await useJournalFontStore.getState().setJournalFont('lora_editorial');
  });

  it('defaults to gel pen and black ink and persists pen tip & ink color', async () => {
    expect(useJournalFontStore.getState().penTipId).toBe('gel');
    expect(useJournalFontStore.getState().inkColorId).toBe('black');

    await useJournalFontStore.getState().setPenTip('fine');
    await useJournalFontStore.getState().setInkColor('pink');
    expect(useJournalFontStore.getState().penTipId).toBe('fine');
    expect(useJournalFontStore.getState().inkColorId).toBe('pink');

    useJournalFontStore.setState({
      penTipId: 'gel',
      inkColorId: 'black',
      isHydrated: false,
    });
    await useJournalFontStore.getState().initializeJournalFont();
    expect(useJournalFontStore.getState().penTipId).toBe('fine');
    expect(useJournalFontStore.getState().inkColorId).toBe('pink');

    await useJournalFontStore.getState().setPenTip('gel');
    await useJournalFontStore.getState().setInkColor('black');
  });
});
