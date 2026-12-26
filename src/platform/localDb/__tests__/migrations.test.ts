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

  it('applies Migration 016 non-destructively and creates v2 shared trip and face contact tables', async () => {
    await runLocalMigrations(localDb);

    await localDb.runAsync(
      `INSERT INTO local_shared_groups (id, name, symmetric_key_ref, created_at, expires_at, status) VALUES (?, ?, ?, ?, ?, ?)`,
      ['g1', 'Goa Trip', 'sec_ref_1', '2026-12-26T00:00:00Z', '2027-01-02T00:00:00Z', 'active'],
    );
    await localDb.runAsync(
      `INSERT INTO local_shared_group_members (group_id, member_id, display_name, joined_at) VALUES (?, ?, ?, ?)`,
      ['g1', 'm1', 'Alex', '2026-12-26T00:00:00Z'],
    );
    await localDb.runAsync(
      `INSERT INTO local_shared_transfers (transfer_id, group_id, sender_member_id, local_media_uri, direction, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ['t1', 'g1', 'm1', null, 'outgoing', 'pending', '2026-12-26T00:00:00Z'],
    );
    await localDb.runAsync(
      `INSERT INTO local_face_contacts (contact_id, display_name, embedding_json, consent_granted_at, created_at) VALUES (?, ?, ?, ?, ?)`,
      ['c1', 'Sam', '[0.6,0.8]', '2026-12-26T00:00:00Z', '2026-12-26T00:00:00Z'],
    );

    const groups = await localDb.getAllAsync<{ id: string }>(`SELECT id FROM local_shared_groups`);
    const members = await localDb.getAllAsync<{ member_id: string }>(
      `SELECT member_id FROM local_shared_group_members`,
    );
    const transfers = await localDb.getAllAsync<{ transfer_id: string }>(
      `SELECT transfer_id FROM local_shared_transfers`,
    );
    const contacts = await localDb.getAllAsync<{ contact_id: string }>(
      `SELECT contact_id FROM local_face_contacts`,
    );

    expect(groups).toHaveLength(1);
    expect(members).toHaveLength(1);
    expect(transfers).toHaveLength(1);
    expect(contacts).toHaveLength(1);

    // Re-running migrations preserves all existing v2 table rows
    await runLocalMigrations(localDb);
    expect(
      await localDb.getAllAsync<{ id: string }>(`SELECT id FROM local_shared_groups`),
    ).toHaveLength(1);
  });
});
