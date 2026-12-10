import { localAiManager } from '@/src/platform/localAi';
import { runJournalAiAction } from '../journalAiActions';

describe('runJournalAiAction', () => {
  beforeEach(() => {
    jest.spyOn(localAiManager, 'hasInferenceBridge').mockReturnValue(false);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates a deterministic summary when no local model is available', async () => {
    const result = await runJournalAiAction('summary', {
      typedNotes: ['We visited the old market. The tea was wonderful. We walked home.'],
    });

    expect(result.engine).toBe('deterministic');
    expect(result.text).toContain('old market');
    expect(result.sourceCount).toBe(1);
  });

  it('suggests a title and tags using only selected source text', async () => {
    const result = await runJournalAiAction('title_tags', {
      ocrText: ['Fresh jasmine flowers from our weekend market trip.'],
    });

    expect(result.text).toContain('Title: Fresh jasmine flowers from our weekend market trip');
    expect(result.text).toContain('#jasmine');
  });

  it('extracts only task and date phrases found in selected text', async () => {
    const result = await runJournalAiAction('tasks_dates', {
      typedNotes: ['Remember to call Sam tomorrow about the trip.'],
    });

    expect(result.text).toContain('call Sam tomorrow');
    expect(result.text).toContain('Possible dates: tomorrow');
  });

  it('returns a neutral message when there are no selected sources', async () => {
    const result = await runJournalAiAction('draft', {});
    expect(result.text).toContain('Add a note or select OCR text');
    expect(result.sourceCount).toBe(0);
  });
});
