import { SummarizerEngine } from '../summarizerEngine';
import { StatsService } from '../statsService';
import { useAiSettingsStore } from '@/src/features/aiActions/aiSettingsStore';
import { generateLiveWritingSuggestion } from '@/src/features/aiActions/journalAiActions';
import { generateAutoPhotoCaption } from '@/src/features/ocr/imageContextGenerator';

describe('Habit Q&A, Live Spark & Auto Photo Caption', () => {
  it('answers "what are the good habits about me" from local_tasks and journal stats instead of returning no records', async () => {
    useAiSettingsStore.setState({ smartFeaturesEnabled: true });

    const mockDb = {
      getAllAsync: jest.fn(async (sql: string) => {
        if (sql.includes('FROM local_tasks')) {
          return [
            { title: 'Morning walk', habit_key: 'morning_walk', is_completed: 1, date: '2026-12-12' },
            { title: 'Morning walk', habit_key: 'morning_walk', is_completed: 1, date: '2026-12-13' },
            { title: 'Drink water', habit_key: 'hydration', is_completed: 1, date: '2026-12-13' },
          ];
        }
        if (sql.includes('FROM local_memories')) {
          return [
            {
              id: 'm1',
              owner_id: 'u1',
              date: '2026-12-13',
              title: 'Fresh start',
              mood: 'happy',
              is_highlight: 1,
              sync_status: 'synced',
              created_at: '2026-12-13T08:00:00Z',
              updated_at: '2026-12-13T08:00:00Z',
            },
          ];
        }
        if (sql.includes('FROM local_memory_items')) {
          return [
            {
              id: 'i1',
              memory_id: 'm1',
              item_type: 'text',
              text_content: 'Went for a morning walk and felt energized.',
              media_path: null,
              ocr_text: null,
              order_index: 0,
              sync_status: 'synced',
              created_at: '2026-12-13T08:00:00Z',
              updated_at: '2026-12-13T08:00:00Z',
            },
          ];
        }
        return [];
      }),
      getFirstAsync: jest.fn(async () => null),
      runAsync: jest.fn(async () => ({ changes: 1, lastInsertRowId: 1 })),
    };

    const mockRepo = {
      getAllMemories: jest.fn(async () => [
        {
          id: 'm1',
          owner_id: 'u1',
          date: '2026-12-13',
          title: 'Fresh start',
          mood: 'happy',
          is_highlight: true,
          sync_status: 'synced',
          created_at: '2026-12-13T08:00:00Z',
          updated_at: '2026-12-13T08:00:00Z',
        },
      ]),
      getAllItems: jest.fn(async () => [
        {
          id: 'i1',
          memory_id: 'm1',
          item_type: 'text',
          text_content: 'Went for a morning walk and felt energized.',
          media_path: null,
          ocr_text: null,
          order_index: 0,
          sync_status: 'synced',
          created_at: '2026-12-13T08:00:00Z',
          updated_at: '2026-12-13T08:00:00Z',
        },
      ]),
      getActiveSealedMemoryIds: jest.fn(async () => new Set<string>()),
    };

    const statsSvc = new StatsService(mockRepo as any);
    const engine = new SummarizerEngine(mockDb as any, statsSvc);
    const res = await engine.answerDiaryQuestion('what are the good habits about me');

    expect(res.answer).not.toContain('No matching entries were found');
    expect(res.answer).toContain('morning_walk (2x)');
    expect(res.answer).toContain('Draft: check against your entries.');
  });

  it('produces non-blocking live writing suggestions and auto photo captions', () => {
    useAiSettingsStore.setState({ smartFeaturesEnabled: true });
    const spark = generateLiveWritingSuggestion({
      text: 'Had coffee with my sister after work today',
      mood: 'happy',
    });
    expect(spark).not.toBeNull();
    expect(spark!.continuation.length).toBeGreaterThan(5);

    const caption = generateAutoPhotoCaption({
      title: 'Sunset Pier',
      mood: 'peaceful',
      hourOfDay: 18,
    });
    expect(caption).toContain('Golden hour');
    expect(caption).toContain('Sunset Pier');
  });
});
