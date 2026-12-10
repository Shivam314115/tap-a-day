import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { StatsService } from '@/src/features/insights/statsService';
import { TaskRepository } from '../taskRepository';
import { buildUserApiSnapshot } from '@/src/features/userApi/userApiFormatter';
import { generateImageContext } from '@/src/features/ocr/imageContextGenerator';

describe('Notebook Checklists, Habit Streaks, Image Context & User API', () => {
  let db: InMemoryDatabase;
  let memRepo: LocalMemoryRepository;
  let taskRepo: TaskRepository;

  beforeEach(async () => {
    db = new InMemoryDatabase();
    await runLocalMigrations(db);
    memRepo = new LocalMemoryRepository(db);
    taskRepo = new TaskRepository(db);
  });

  it('creates, toggles, deletes tasks and computes habit streaks & completion rate', async () => {
    const t1 = await taskRepo.createTask({
      date: '2026-12-07',
      title: 'Read 20 pages of Clean Code',
      habitKey: 'read',
    });
    const t2 = await taskRepo.createTask({
      date: '2026-12-06',
      title: 'Evening chapter read',
      habitKey: 'read',
    });
    await taskRepo.createTask({
      date: '2026-12-07',
      title: '30m walk',
      habitKey: 'walk',
    });

    await taskRepo.toggleTask(t1.id);
    await taskRepo.toggleTask(t2.id);

    const dec7Tasks = await taskRepo.getTasksByDate('2026-12-07');
    expect(dec7Tasks).toHaveLength(2);
    expect(dec7Tasks[0].is_completed).toBe(true);

    const habits = await taskRepo.getHabitStats(new Date('2026-12-07T12:00:00Z'));
    const readStat = habits.find((h) => h.habitKey === 'read');
    expect(readStat).toBeDefined();
    expect(readStat?.completedCount).toBe(2);
    expect(readStat?.totalTasks).toBe(2);
    expect(readStat?.completionRate).toBe(100);
    expect(readStat?.currentStreak).toBe(2);
    expect(readStat?.recentActivity).toHaveLength(7);
    expect(readStat?.recentActivity.at(-1)).toEqual({
      date: '2026-12-07',
      taskCount: 1,
      completedCount: 1,
    });
    expect(readStat?.recentActivity.at(-2)).toEqual({
      date: '2026-12-06',
      taskCount: 1,
      completedCount: 1,
    });

    await taskRepo.deleteTask(t1.id);
    const afterDelete = await taskRepo.getTasksByDate('2026-12-07');
    expect(afterDelete).toHaveLength(1);
  });

  it('combines OCR text with same-day written notes & caption into ai_context', async () => {
    const now = new Date().toISOString();
    const context = await generateImageContext({
      ocrText: 'INDIGO FLIGHT 6E-402\nDEL -> BLR\nGATE 14',
      photoCaption: 'Boarding pass at dawn',
      memory: {
        id: 'mem-ctx-1',
        owner_id: 'local_user',
        date: '2026-12-07',
        title: 'Flight to Bengaluru',
        mood: 'excited',
        place_name: 'Indira Gandhi Airport',
        is_highlight: true,
        sync_status: 'synced',
        created_at: now,
        updated_at: now,
      },
      siblingItems: [
        {
          id: 'note-ctx-1',
          memory_id: 'mem-ctx-1',
          item_type: 'text',
          text_content: 'Left early to catch the morning flight to meet the team.',
          media_path: null,
          latitude: null,
          longitude: null,
          place_name: null,
          order_index: 0,
          sync_status: 'synced',
          created_at: now,
          updated_at: now,
        },
      ],
    });

    expect(context).toContain('Boarding pass at dawn');
    expect(context).toContain('INDIGO FLIGHT 6E-402');
    expect(context).toContain('Flight to Bengaluru');
    expect(context).toContain('Indira Gandhi Airport');
  });

  it('builds a structured User API v1.0 JSON snapshot across journal & habits', async () => {
    const now = new Date().toISOString();
    await memRepo.saveMemory({
      id: 'mem-api-1',
      owner_id: 'local_user',
      date: '2026-12-07',
      title: 'Deep Focus Day',
      mood: 'happy',
      place_name: 'Studio Desk',
      is_highlight: true,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });
    await memRepo.saveItem({
      id: 'item-api-1',
      memory_id: 'mem-api-1',
      item_type: 'text',
      text_content: 'Built the dynamic notebook canvas and physical checklists.',
      media_path: null,
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: 0,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });

    await taskRepo.createTask({
      date: '2026-12-07',
      title: 'Finish canvas upgrade',
      habitKey: 'journal',
    });

    const statsSvc = new StatsService(memRepo);
    const snapshot = await buildUserApiSnapshot({
      userId: 'usr-test-1',
      statsSvc,
      taskRepo,
    });

    expect(snapshot.schemaVersion).toBe('1.0');
    expect(snapshot.userId).toBe('usr-test-1');
    expect(snapshot.summaryStats.totalMemories).toBe(1);
    expect(snapshot.tasks).toHaveLength(1);
    expect(snapshot.tasks[0].completed).toBe(false);
    expect(snapshot.habits.length).toBeGreaterThanOrEqual(1);
    expect(snapshot.memories[0].title).toBe('Deep Focus Day');
  });
});
