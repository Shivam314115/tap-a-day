import { localDb } from '../index';
import { runLocalMigrations, MIGRATIONS } from '../migrations';

describe('Local Database Migrations (T4.1)', () => {
  beforeEach(async () => {
    await localDb.closeAsync();
    await localDb.init();
  });

  afterAll(async () => {
    await localDb.closeAsync();
  });

  it('runs initial migrations and records them in local_migrations', async () => {
    await runLocalMigrations(localDb);

    const rows = await localDb.getAllAsync<{ id: number; name: string }>(
      'SELECT id, name FROM local_migrations',
    );

    expect(rows.length).toBe(MIGRATIONS.length);
    expect(rows[0].name).toBe('001_initial_local_schema');
  });

  it('is idempotent and does not re-apply already executed migrations', async () => {
    await runLocalMigrations(localDb);
    const countFirst = (
      await localDb.getAllAsync<{ id: number }>('SELECT id FROM local_migrations')
    ).length;

    // Run again
    await runLocalMigrations(localDb);
    const countSecond = (
      await localDb.getAllAsync<{ id: number }>('SELECT id FROM local_migrations')
    ).length;

    expect(countSecond).toBe(countFirst);
  });
});
