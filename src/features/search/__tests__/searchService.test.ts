import { searchService } from '../searchService';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { supabase } from '@/src/lib/supabase';
import { taskRepository } from '@/src/features/tasks/taskRepository';
import { organizationRepository } from '@/src/features/organization/organizationRepository';

describe('SearchService (T10.1 & T10.2)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('search with local SQLite fallback', () => {
    it('searches memories by keyword matching title and item text snippet', async () => {
      jest.spyOn(supabase.auth, 'getSession').mockResolvedValue({
        data: { session: null },
        error: null,
      } as any);

      jest.spyOn(localMemoryRepository, 'searchMemories').mockResolvedValue([
        {
          id: 'mem-1',
          date: '2026-11-20',
          title: 'Walk in Central Park',
          mood: 'happy',
          place_name: 'New York',
          is_highlight: false,
          snippet: '...the trees were golden in the sunshine...',
          has_photo: true,
          has_voice: false,
        },
      ]);

      const results = await searchService.search({ query: 'golden' });

      expect(results).toHaveLength(1);
      expect(results[0].title).toBe('Walk in Central Park');
      expect(results[0].snippet).toContain('golden');
      expect(results[0].is_offline_result).toBe(true);
      expect(localMemoryRepository.searchMemories).toHaveBeenCalledWith(
        expect.objectContaining({ query: 'golden' }),
      );
    });

    it('includes local checklist task matches in memory search', async () => {
      jest.spyOn(supabase.auth, 'getSession').mockResolvedValue({
        data: { session: null },
        error: null,
      } as any);
      jest.spyOn(localMemoryRepository, 'searchMemories').mockResolvedValue([]);
      jest.spyOn(taskRepository, 'getAllTasks').mockResolvedValue([
        {
          id: 'task-1',
          memory_date: '2026-12-06',
          title: 'Call the dentist',
          is_completed: false,
          habit_key: null,
          order_index: 0,
          completed_at: null,
          created_at: '2026-12-06T09:00:00.000Z',
          updated_at: '2026-12-06T09:00:00.000Z',
        },
      ]);
      jest.spyOn(organizationRepository, 'getAllTaggedMemories').mockResolvedValue([]);
      jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue({
        id: 'memory-task',
        owner_id: 'local_user',
        date: '2026-12-06',
        title: 'A full day',
        mood: null,
        place_name: null,
        is_highlight: false,
        sync_status: 'synced',
        created_at: '2026-12-06T09:00:00.000Z',
        updated_at: '2026-12-06T09:00:00.000Z',
      });
      jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([]);

      const results = await searchService.search({ query: 'dentist' });

      expect(results).toHaveLength(1);
      expect(results[0].snippet).toBe('Task: Call the dentist');
    });

    it('includes user tags in local search matches', async () => {
      jest.spyOn(supabase.auth, 'getSession').mockResolvedValue({
        data: { session: null },
        error: null,
      } as any);
      jest.spyOn(localMemoryRepository, 'searchMemories').mockResolvedValue([]);
      jest.spyOn(taskRepository, 'getAllTasks').mockResolvedValue([]);
      jest.spyOn(organizationRepository, 'getAllTaggedMemories').mockResolvedValue([
        { memoryId: 'memory-tagged', tag: 'Family trip' },
      ]);
      jest.spyOn(localMemoryRepository, 'getMemoryById').mockResolvedValue({
        id: 'memory-tagged',
        owner_id: 'local_user',
        date: '2026-11-02',
        title: 'Weekend away',
        mood: null,
        place_name: null,
        is_highlight: false,
        sync_status: 'synced',
        created_at: '2026-11-02T09:00:00.000Z',
        updated_at: '2026-11-02T09:00:00.000Z',
      });
      jest.spyOn(localMemoryRepository, 'getItemsByMemoryId').mockResolvedValue([]);

      const results = await searchService.search({ query: 'family' });

      expect(results).toHaveLength(1);
      expect(results[0].snippet).toBe('Tag: Family trip');
    });

    it('filters memories by mood', async () => {
      jest.spyOn(supabase.auth, 'getSession').mockResolvedValue({
        data: { session: null },
        error: null,
      } as any);

      jest.spyOn(localMemoryRepository, 'searchMemories').mockResolvedValue([
        {
          id: 'mem-2',
          date: '2026-10-15',
          title: 'Quiet morning reading',
          mood: 'calm',
          place_name: 'Home',
          is_highlight: true,
          snippet: 'Reading by the window.',
          has_photo: false,
          has_voice: true,
        },
      ]);

      const results = await searchService.search({ mood: 'calm' });

      expect(results).toHaveLength(1);
      expect(results[0].mood).toBe('calm');
      expect(localMemoryRepository.searchMemories).toHaveBeenCalledWith(
        expect.objectContaining({ mood: 'calm' }),
      );
    });

    it('filters memories by year and place', async () => {
      jest.spyOn(supabase.auth, 'getSession').mockResolvedValue({
        data: { session: null },
        error: null,
      } as any);

      jest.spyOn(localMemoryRepository, 'searchMemories').mockResolvedValue([
        {
          id: 'mem-3',
          date: '2026-05-10',
          title: 'Beach trip',
          mood: 'excited',
          place_name: 'Goa',
          is_highlight: true,
          snippet: 'Waves and warm sand.',
          has_photo: true,
          has_voice: true,
        },
      ]);

      const results = await searchService.search({ year: 2026, place: 'Goa' });

      expect(results).toHaveLength(1);
      expect(results[0].place_name).toBe('Goa');
      expect(localMemoryRepository.searchMemories).toHaveBeenCalledWith(
        expect.objectContaining({ year: 2026, place: 'Goa' }),
      );
    });

    it('falls back to local SQLite when remote Supabase query throws or network errors', async () => {
      jest.spyOn(supabase.auth, 'getSession').mockResolvedValue({
        data: { session: { user: { id: 'user-1' } } },
        error: null,
      } as any);

      jest.spyOn(supabase, 'from').mockImplementation(() => {
        throw new Error('Network request failed');
      });

      jest.spyOn(localMemoryRepository, 'searchMemories').mockResolvedValue([
        {
          id: 'mem-4',
          date: '2026-01-01',
          title: 'New Year Sunrise',
          mood: 'grateful',
          place_name: 'Shimla',
          is_highlight: true,
          snippet: 'First sun of the year.',
          has_photo: false,
          has_voice: false,
        },
      ]);

      const results = await searchService.search({ query: 'sunrise' });

      expect(results).toHaveLength(1);
      expect(results[0].title).toBe('New Year Sunrise');
      expect(results[0].is_offline_result).toBe(true);
    });
  });

  describe('checkDateStatus (T10.2 Jump to Date)', () => {
    it('returns exists true when memory exists for date', async () => {
      const mockMem = {
        id: 'mem-10',
        owner_id: 'user-1',
        date: '2026-11-22',
        title: 'Today memory',
        mood: 'happy',
        place_name: 'Park',
        latitude: null,
        longitude: null,
        is_highlight: false,
        sync_status: 'synced' as const,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(mockMem);

      const status = await searchService.checkDateStatus('2026-11-22');

      expect(status.exists).toBe(true);
      expect(status.memory?.title).toBe('Today memory');
    });

    it('returns exists false when no memory exists for date', async () => {
      jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(null);

      const status = await searchService.checkDateStatus('2026-12-25');

      expect(status.exists).toBe(false);
      expect(status.memory).toBeNull();
    });
  });
});
