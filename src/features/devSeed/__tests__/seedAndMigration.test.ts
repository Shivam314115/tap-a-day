import { localDb } from '@/src/platform/localDb';
import { MIGRATIONS, runLocalMigrations } from '@/src/platform/localDb/migrations';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { taskRepository } from '@/src/features/tasks/taskRepository';
import { organizationRepository } from '@/src/features/organization/organizationRepository';
import { seedDevDataset } from '../seedDataset';

describe('Dev Seed Dataset (2,000 entries) & Migration Survival', () => {
  beforeEach(async () => {
    await localDb.closeAsync();
    await localDb.init();
  });

  afterAll(async () => {
    await localDb.closeAsync();
  });

  it('generates 2,000 entries with moods, tags, checklists, OCR text, media refs, and 10-media day', async () => {
    await runLocalMigrations(localDb);
    const summary = await seedDevDataset(localDb, {
      entryCount: 2000,
      baseDate: '2026-12-08',
    });

    expect(summary.memoriesCreated).toBe(2000);
    expect(summary.itemsCreated).toBeGreaterThanOrEqual(3000);
    expect(summary.tasksCreated).toBeGreaterThanOrEqual(1500);
    expect(summary.tagsCreated).toBe(12);
    expect(summary.memoryTagsCreated).toBe(4000);
    expect(summary.collectionsCreated).toBe(3);
    expect(summary.tenMediaDayDate).toBe('2026-12-07');

    const memories = await localMemoryRepository.getAllMemories();
    expect(memories).toHaveLength(2000);
    expect(new Set(memories.map((m) => m.mood).filter(Boolean)).size).toBe(8);

    const tenMediaMemory = await localMemoryRepository.getMemoryByDate('2026-12-07');
    expect(tenMediaMemory).not.toBeNull();
    const tenItems = await localMemoryRepository.getItemsByMemoryId(tenMediaMemory!.id);
    const mediaItems = tenItems.filter(
      (item) => item.item_type === 'photo' || item.item_type === 'video' || item.item_type === 'voice',
    );
    expect(mediaItems).toHaveLength(10);

    const allItems = await localMemoryRepository.getAllItems();
    expect(allItems.some((item) => item.ocr_status === 'done' && Boolean(item.ocr_text))).toBe(
      true,
    );

    const tasks = await taskRepository.getAllTasks();
    expect(tasks.length).toBe(summary.tasksCreated);

    const tags = await organizationRepository.listTags();
    expect(tags.length).toBe(12);
  });

  it('preserves all 2,000 seeded entries when migrations re-run', async () => {
    await runLocalMigrations(localDb);
    const summary = await seedDevDataset(localDb, { entryCount: 2000 });

    await runLocalMigrations(localDb);

    const memories = await localMemoryRepository.getAllMemories();
    const items = await localMemoryRepository.getAllItems();
    const tasks = await taskRepository.getAllTasks();

    expect(memories).toHaveLength(summary.memoriesCreated);
    expect(items).toHaveLength(summary.itemsCreated);
    expect(tasks).toHaveLength(summary.tasksCreated);
  });

  it('preserves pre-existing entries when upgrading from migration 005 to latest', async () => {
    await localDb.execAsync(`
      CREATE TABLE IF NOT EXISTS local_migrations (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        applied_at TEXT NOT NULL
      )
    `);

    for (const m of MIGRATIONS.filter((mig) => mig.id <= 5)) {
      await m.up(localDb);
      await localDb.runAsync(
        'INSERT INTO local_migrations (id, name, applied_at) VALUES (?, ?, ?)',
        [m.id, m.name, '2026-01-01T00:00:00.000Z'],
      );
    }

    await localDb.runAsync(
      `INSERT INTO local_memories (id, owner_id, date, title, mood, place_name, latitude, longitude, is_highlight, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'legacy-mem-1',
        'local-user',
        '2025-05-10',
        'Legacy Entry',
        'calm',
        'Old Cafe',
        null,
        null,
        1,
        'synced',
        '2025-05-10T10:00:00.000Z',
        '2025-05-10T10:00:00.000Z',
      ],
    );

    await localDb.runAsync(
      `INSERT INTO local_memory_items (id, memory_id, item_type, text_content, media_path, latitude, longitude, place_name, order_index, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'legacy-item-1',
        'legacy-mem-1',
        'text',
        'Written before migration 006',
        null,
        null,
        null,
        null,
        0,
        'synced',
        '2025-05-10T10:00:00.000Z',
        '2025-05-10T10:00:00.000Z',
      ],
    );

    await runLocalMigrations(localDb);

    const mem = await localMemoryRepository.getMemoryByDate('2025-05-10');
    expect(mem?.title).toBe('Legacy Entry');
    expect(mem?.mood).toBe('calm');
    const items = await localMemoryRepository.getItemsByMemoryId('legacy-mem-1');
    expect(items).toHaveLength(1);
    expect(items[0].text_content).toBe('Written before migration 006');
  });
});
