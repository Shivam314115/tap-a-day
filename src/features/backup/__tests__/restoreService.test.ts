import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { TaskRepository } from '@/src/features/tasks/taskRepository';
import { OrganizationRepository } from '@/src/features/organization/organizationRepository';
import { restoreUserDataArchive } from '../restoreService';

describe('restoreUserDataArchive', () => {
  it('merges new days and related local data while skipping dates already on the device', async () => {
    const db = new InMemoryDatabase();
    await runLocalMigrations(db);
    const memoryRepo = new LocalMemoryRepository(db);
    const taskRepo = new TaskRepository(db);
    const organizationRepo = new OrganizationRepository(db);
    const now = '2026-12-01T12:00:00.000Z';

    await memoryRepo.saveMemory({
      id: 'existing-memory',
      owner_id: 'local_user',
      date: '2026-12-01',
      title: 'Keep my local version',
      mood: null,
      is_highlight: false,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });

    const archive = {
      manifest: { appName: 'Tap a Day', version: '1.0.0' },
      memories: [
        {
          id: 'old-snapshot',
          owner_id: 'local_user',
          date: '2026-12-01',
          title: 'Backup version should not replace local',
          mood: null,
          is_highlight: false,
          is_pinned: true,
          sync_status: 'synced',
          created_at: now,
          updated_at: now,
        },
        {
          id: 'new-memory',
          owner_id: 'local_user',
          date: '2026-12-02',
          title: 'New imported day',
          mood: 'calm',
          is_highlight: false,
          sync_status: 'synced',
          created_at: now,
          updated_at: now,
        },
      ],
      items: [
        {
          id: 'new-note',
          memory_id: 'new-memory',
          item_type: 'text',
          text_content: 'An imported note',
          order_index: 0,
          created_at: now,
          updated_at: now,
        },
      ],
      tasks: [
        {
          id: 'imported-task',
          memory_date: '2026-12-02',
          title: 'Pack the camera',
          is_completed: false,
          habit_key: null,
          order_index: 0,
          completed_at: null,
          created_at: now,
          updated_at: now,
        },
      ],
      taggedMemories: [{ memoryId: 'new-memory', tag: 'Travel' }],
      collections: [{ id: 'collection-old', name: 'Winter trip' }],
      collectionMemberships: [
        { collectionId: 'collection-old', memoryId: 'new-memory', orderIndex: 0, createdAt: now },
      ],
    };

    const result = await restoreUserDataArchive(JSON.stringify(archive), {
      memoryRepo,
      taskRepo,
      organizationRepo,
    });

    expect(result).toMatchObject({
      success: true,
      importedMemories: 1,
      skippedExistingDates: 1,
      importedItems: 1,
      importedTasks: 1,
    });
    expect((await memoryRepo.getMemoryByDate('2026-12-01'))?.title).toBe('Keep my local version');
    expect((await memoryRepo.getMemoryByDate('2026-12-02'))?.title).toBe('New imported day');
    expect(await organizationRepo.getTagsForMemory('new-memory')).toEqual(['Travel']);
    expect((await taskRepo.getTasksByDate('2026-12-02'))[0].title).toBe('Pack the camera');
    expect(await organizationRepo.getMemoryIdsForCollection((await organizationRepo.listCollections())[0].id)).toEqual(['new-memory']);
  });

  it('rejects malformed or unrelated JSON without writing data', async () => {
    const db = new InMemoryDatabase();
    await runLocalMigrations(db);
    const memoryRepo = new LocalMemoryRepository(db);

    const result = await restoreUserDataArchive('{"manifest":{"appName":"Other"},"memories":[],"items":[]}', {
      memoryRepo,
    });

    expect(result.success).toBe(false);
    expect(result.importedMemories).toBe(0);
    expect(await memoryRepo.getAllMemories()).toEqual([]);
  });
});
