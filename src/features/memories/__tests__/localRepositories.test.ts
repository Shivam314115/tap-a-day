import { localDb } from '@/src/platform/localDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { draftRepository, LocalDraft } from '@/src/features/drafts/draftRepository';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '../localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';

describe('Local Database Repositories (T4.1)', () => {
  beforeEach(async () => {
    await localDb.closeAsync();
    await localDb.init();
    await runLocalMigrations(localDb);
  });

  afterAll(async () => {
    await localDb.closeAsync();
  });

  describe('Draft Repository', () => {
    const mockDraft: LocalDraft = {
      id: 'draft-1',
      date: '2026-11-22',
      title: 'A gentle morning',
      mood: 'calm',
      text_content: 'Woke up early to watch the sunrise.',
      is_highlight: true,
      updated_at: new Date().toISOString(),
    };

    it('saves and retrieves a draft by date', async () => {
      await draftRepository.saveDraft(mockDraft);
      const retrieved = await draftRepository.getDraftByDate('2026-11-22');

      expect(retrieved).not.toBeNull();
      expect(retrieved?.id).toBe(mockDraft.id);
      expect(retrieved?.title).toBe(mockDraft.title);
      expect(retrieved?.mood).toBe('calm');
      expect(retrieved?.is_highlight).toBe(true);
    });

    it('updates an existing draft on the same date (INSERT OR REPLACE)', async () => {
      await draftRepository.saveDraft(mockDraft);

      const updatedDraft: LocalDraft = {
        ...mockDraft,
        text_content: 'Updated content for the evening.',
        mood: 'happy',
      };
      await draftRepository.saveDraft(updatedDraft);

      const retrieved = await draftRepository.getDraftByDate('2026-11-22');
      expect(retrieved?.text_content).toBe('Updated content for the evening.');
      expect(retrieved?.mood).toBe('happy');

      const all = await draftRepository.getAllDrafts();
      expect(all.length).toBe(1);
    });

    it('deletes a draft by date', async () => {
      await draftRepository.saveDraft(mockDraft);
      expect(await draftRepository.getDraftByDate('2026-11-22')).not.toBeNull();

      await draftRepository.deleteDraft('2026-11-22');
      expect(await draftRepository.getDraftByDate('2026-11-22')).toBeNull();
    });
  });

  describe('Local Memory & Items Repository', () => {
    const mockMemory: LocalMemory = {
      id: 'mem-1',
      owner_id: 'user-1',
      date: '2026-11-20',
      title: 'Trip to Lisbon',
      mood: 'energized',
      place_name: 'Lisbon, Portugal',
      latitude: 38.7223,
      longitude: -9.1393,
      is_highlight: true,
      sync_status: 'synced',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const mockItem1: LocalMemoryItem = {
      id: 'item-1',
      memory_id: 'mem-1',
      item_type: 'text',
      text_content: 'Exploring the hills of Alfama.',
      media_path: null,
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: 0,
      sync_status: 'synced',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const mockItem2: LocalMemoryItem = {
      id: 'item-2',
      memory_id: 'mem-1',
      item_type: 'place',
      text_content: null,
      media_path: null,
      latitude: 38.7118,
      longitude: -9.1299,
      place_name: 'Alfama, Lisbon',
      order_index: 1,
      sync_status: 'synced',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    it('saves and retrieves memory and its items', async () => {
      await localMemoryRepository.saveMemory(mockMemory);
      await localMemoryRepository.saveItem(mockItem1);
      await localMemoryRepository.saveItem(mockItem2);

      const memByDate = await localMemoryRepository.getMemoryByDate('2026-11-20');
      expect(memByDate).not.toBeNull();
      expect(memByDate?.title).toBe('Trip to Lisbon');
      expect(memByDate?.is_highlight).toBe(true);
      expect(memByDate?.place_name).toBe('Lisbon, Portugal');
      expect(memByDate?.latitude).toBe(38.7223);
      expect(memByDate?.longitude).toBe(-9.1393);

      const items = await localMemoryRepository.getItemsByMemoryId('mem-1');
      expect(items.length).toBe(2);
      expect(items[0].item_type).toBe('text');
      expect(items[1].place_name).toBe('Alfama, Lisbon');
    });

    it('retrieves recent memories ordered by date descending', async () => {
      await localMemoryRepository.saveMemory({
        ...mockMemory,
        id: 'mem-older',
        date: '2026-11-10',
      });
      await localMemoryRepository.saveMemory({
        ...mockMemory,
        id: 'mem-newer',
        date: '2026-11-21',
      });

      const recent = await localMemoryRepository.getRecentMemories(5);
      expect(recent.length).toBe(2);
      expect(recent[0].date).toBe('2026-11-21');
      expect(recent[1].date).toBe('2026-11-10');
    });

    it('deletes memory and its items', async () => {
      await localMemoryRepository.saveMemory(mockMemory);
      await localMemoryRepository.saveItem(mockItem1);

      await localMemoryRepository.deleteMemory('mem-1');
      expect(await localMemoryRepository.getMemoryById('mem-1')).toBeNull();
      expect((await localMemoryRepository.getItemsByMemoryId('mem-1')).length).toBe(0);
    });
  });

  describe('Sync Queue Repository', () => {
    it('enqueues, peeks, and dequeues sync operations in FIFO order', async () => {
      const id1 = await syncQueueRepository.enqueue({
        entity_type: 'memory',
        entity_id: 'mem-100',
        operation: 'insert',
        payload: JSON.stringify({ title: 'Offline created' }),
      });

      const id2 = await syncQueueRepository.enqueue({
        entity_type: 'memory_item',
        entity_id: 'item-200',
        operation: 'insert',
        payload: JSON.stringify({ text_content: 'Item text' }),
      });

      expect(await syncQueueRepository.getQueueLength()).toBe(2);

      const peeked = await syncQueueRepository.peekQueue(10);
      expect(peeked.length).toBe(2);
      expect(peeked[0].id).toBe(id1);
      expect(peeked[0].entity_id).toBe('mem-100');
      expect(peeked[1].id).toBe(id2);

      // Dequeue first item
      await syncQueueRepository.dequeue(id1);
      expect(await syncQueueRepository.getQueueLength()).toBe(1);

      const remaining = await syncQueueRepository.peekQueue();
      expect(remaining[0].id).toBe(id2);
    });

    it('records failed sync attempts and error messages', async () => {
      const id = await syncQueueRepository.enqueue({
        entity_type: 'memory',
        entity_id: 'mem-fail',
        operation: 'update',
        payload: '{}',
      });

      await syncQueueRepository.markFailed(id, 'Network connection timed out');
      const items = await syncQueueRepository.peekQueue();

      expect(items[0].attempts).toBe(1);
      expect(items[0].last_error).toBe('Network connection timed out');
    });
  });
});
