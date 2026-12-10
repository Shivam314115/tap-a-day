import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { OrganizationRepository } from '../organizationRepository';

describe('OrganizationRepository', () => {
  it('normalizes and limits per-memory tags and returns them in the original casing', async () => {
    const db = new InMemoryDatabase();
    await runLocalMigrations(db);
    const repository = new OrganizationRepository(db);

    const saved = await repository.setMemoryTags('memory-1', [
      '  Family  ',
      'family',
      '  weekend trip ',
    ]);

    expect(saved).toEqual(['Family', 'weekend trip']);
    expect(await repository.getTagsForMemory('memory-1')).toEqual([
      'Family',
      'weekend trip',
    ]);
    expect((await repository.getAllTaggedMemories()).map(({ tag }) => tag)).toEqual([
      'Family',
      'weekend trip',
    ]);
  });

  it('creates collections idempotently and tracks local memory membership', async () => {
    const db = new InMemoryDatabase();
    await runLocalMigrations(db);
    const repository = new OrganizationRepository(db);

    const first = await repository.createCollection('Summer trip');
    const duplicate = await repository.createCollection('  SUMMER   TRIP ');
    expect(first?.id).toBe(duplicate?.id);
    expect(first).not.toBeNull();

    await repository.addMemoryToCollection(first!.id, 'memory-1');
    await repository.addMemoryToCollection(first!.id, 'memory-1');
    expect(await repository.getMemoryIdsForCollection(first!.id)).toEqual(['memory-1']);
    expect((await repository.listCollections())[0].memory_count).toBe(1);

    await repository.removeMemoryFromCollection(first!.id, 'memory-1');
    expect(await repository.getMemoryIdsForCollection(first!.id)).toEqual([]);
  });
});
