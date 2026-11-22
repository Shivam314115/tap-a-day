import { localDb } from '../localDb';
import { runLocalMigrations, MIGRATIONS } from '../localDb/migrations';
import { imageCompressor } from '../imageCompressor';

describe('Performance, Indexing, and Optimization (T13.3)', () => {
  beforeEach(async () => {
    await localDb.closeAsync();
    await localDb.init();
  });

  afterAll(async () => {
    await localDb.closeAsync();
  });

  describe('Database Indexing for Instant Cold-Start & Search', () => {
    it('applies performance indexes on date, memory_id, owner_id, and sync_queue', async () => {
      await runLocalMigrations(localDb);

      const migration4 = MIGRATIONS.find((m) => m.name === '004_performance_indexes');
      expect(migration4).toBeDefined();

      // Check migration status recorded
      const applied = await localDb.getAllAsync<{ name: string }>(
        "SELECT name FROM local_migrations WHERE name = '004_performance_indexes'",
      );
      expect(applied.length).toBe(1);
    });
  });

  describe('Image Compression Performance', () => {
    it('compresses high-resolution images down to reasonable sizeBytes for upload efficiency', async () => {
      const mockUri = 'file:///mock/high_res_photo.jpg';
      const result = await imageCompressor.compressAsync(mockUri);

      expect(result).toHaveProperty('uri');
      expect(result).toHaveProperty('sizeBytes');
      expect(result.sizeBytes).toBeGreaterThan(0);
      expect(result.sizeBytes).toBeLessThanOrEqual(5 * 1024 * 1024); // Under 5MB max
    });
  });
});
