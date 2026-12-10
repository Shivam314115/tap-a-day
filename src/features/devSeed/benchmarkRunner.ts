import { ILocalDb, localDb } from '@/src/platform/localDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { searchService } from '@/src/features/search/searchService';
import { taskRepository } from '@/src/features/tasks/taskRepository';
import { seedDevDataset } from './seedDataset';

export interface Phase0BenchmarkReport {
  timestamp: string;
  seed1kMs: number;
  search1kQueryMs: number;
  search1kResults: number;
  search1kMoodMs: number;
  seed5kMs: number;
  search5kQueryMs: number;
  search5kResults: number;
  search5kMoodMs: number;
  seed2kMs: number;
  todayLoadQueryMs: number;
  day10MediaQueryMs: number;
  day10MediaItemCount: number;
  migrationReseedCheckMs: number;
  survivingMemoriesAt2k: number;
}

export async function runSqliteBenchmarks(
  db: ILocalDb = localDb,
  onProgress?: (stage: string) => void,
): Promise<Phase0BenchmarkReport> {
  await runLocalMigrations(db);

  onProgress?.('Seeding 1,000 entries...');
  const seed1k = await seedDevDataset(db, {
    entryCount: 1000,
    clearExisting: true,
    includeTenMediaDay: true,
  });

  const t1q = Date.now();
  const res1kQuery = await searchService.searchLocal({ query: 'coffee' });
  const search1kQueryMs = Date.now() - t1q;

  const t1m = Date.now();
  await searchService.searchLocal({ mood: 'happy', year: 2026 });
  const search1kMoodMs = Date.now() - t1m;

  onProgress?.('Seeding 5,000 entries...');
  const seed5k = await seedDevDataset(db, {
    entryCount: 5000,
    clearExisting: true,
    includeTenMediaDay: true,
  });

  const t5q = Date.now();
  const res5kQuery = await searchService.searchLocal({ query: 'coffee' });
  const search5kQueryMs = Date.now() - t5q;

  const t5m = Date.now();
  await searchService.searchLocal({ mood: 'happy', year: 2025 });
  const search5kMoodMs = Date.now() - t5m;

  onProgress?.('Seeding 2,000 entries (standard dev seed)...');
  const seed2k = await seedDevDataset(db, {
    entryCount: 2000,
    clearExisting: true,
    includeTenMediaDay: true,
  });

  onProgress?.('Measuring Today & 10-media Day queries...');
  const tToday = Date.now();
  await Promise.all([
    localMemoryRepository.getRecentMemories(10),
    localMemoryRepository.getAllMemoryDates(),
    localMemoryRepository.getMemoryByDate('2026-12-08'),
  ]);
  const todayLoadQueryMs = Date.now() - tToday;

  const tDay10 = Date.now();
  const day10Mem = await localMemoryRepository.getMemoryByDate('2026-12-07');
  const day10Items = day10Mem
    ? await localMemoryRepository.getItemsByMemoryId(day10Mem.id)
    : [];
  await taskRepository.getTasksByDate('2026-12-07');
  const day10MediaQueryMs = Date.now() - tDay10;

  onProgress?.('Testing migration survival on 2,000 entries...');
  const tMig = Date.now();
  await runLocalMigrations(db);
  const surviving = await localMemoryRepository.getAllMemoryDates();
  const migrationReseedCheckMs = Date.now() - tMig;

  return {
    timestamp: new Date().toISOString(),
    seed1kMs: seed1k.elapsedMs,
    search1kQueryMs,
    search1kResults: res1kQuery.length,
    search1kMoodMs,
    seed5kMs: seed5k.elapsedMs,
    search5kQueryMs,
    search5kResults: res5kQuery.length,
    search5kMoodMs,
    seed2kMs: seed2k.elapsedMs,
    todayLoadQueryMs,
    day10MediaQueryMs,
    day10MediaItemCount: day10Items.length,
    migrationReseedCheckMs,
    survivingMemoriesAt2k: surviving.length,
  };
}
