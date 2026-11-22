import { localDb, ILocalDb } from '@/src/platform/localDb';

export interface SyncQueueItem {
  id: number;
  entity_type: 'memory' | 'memory_item';
  entity_id: string;
  operation: 'insert' | 'update' | 'delete';
  payload: string; // JSON stringified data
  attempts: number;
  last_error: string | null;
  created_at: string;
}

export class SyncQueueRepository {
  constructor(private db: ILocalDb = localDb) {}

  async enqueue(
    entry: Omit<SyncQueueItem, 'id' | 'attempts' | 'created_at' | 'last_error'>,
  ): Promise<number> {
    const result = await this.db.runAsync(
      `INSERT INTO sync_queue (entity_type, entity_id, operation, payload, attempts, last_error, created_at) VALUES (?, ?, ?, ?, 0, NULL, ?)`,
      [
        entry.entity_type,
        entry.entity_id,
        entry.operation,
        entry.payload,
        new Date().toISOString(),
      ],
    );
    return result.lastInsertRowId;
  }

  async peekQueue(limit = 20): Promise<SyncQueueItem[]> {
    const rows = await this.db.getAllAsync<any>(
      `SELECT * FROM sync_queue ORDER BY id ASC LIMIT ${limit}`,
    );
    return rows.map((row) => ({
      id: row.id,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      operation: row.operation,
      payload: row.payload,
      attempts: row.attempts,
      last_error: row.last_error,
      created_at: row.created_at,
    }));
  }

  async dequeue(id: number): Promise<void> {
    await this.db.runAsync(`DELETE FROM sync_queue WHERE id = ?`, [id]);
  }

  async markFailed(id: number, errorMessage: string): Promise<void> {
    await this.db.runAsync(
      `UPDATE sync_queue SET attempts = attempts + 1, last_error = ? WHERE id = ?`,
      [errorMessage, id],
    );
  }

  async getQueueLength(): Promise<number> {
    const rows = await this.db.getAllAsync<any>(`SELECT id FROM sync_queue`);
    return rows.length;
  }

  async clearQueue(): Promise<void> {
    await this.db.runAsync(`DELETE FROM sync_queue`);
  }
}

export const syncQueueRepository = new SyncQueueRepository();
