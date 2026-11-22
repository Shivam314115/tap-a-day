import { localDb, ILocalDb } from '@/src/platform/localDb';

export interface LocalMemory {
  id: string;
  owner_id: string;
  date: string; // YYYY-MM-DD
  title: string | null;
  mood: string | null;
  place_name?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  is_highlight: boolean;
  sync_status: 'synced' | 'pending_insert' | 'pending_update' | 'pending_delete';
  created_at: string;
  updated_at: string;
}

export interface LocalMemoryItem {
  id: string;
  memory_id: string;
  item_type: 'text' | 'photo' | 'voice' | 'place';
  text_content: string | null;
  media_path: string | null;
  latitude: number | null;
  longitude: number | null;
  place_name: string | null;
  duration_sec?: number | null;
  order_index: number;
  sync_status: 'synced' | 'pending_insert' | 'pending_update' | 'pending_delete';
  created_at: string;
  updated_at: string;
}

export class LocalMemoryRepository {
  constructor(private db: ILocalDb = localDb) {}

  async saveMemory(memory: LocalMemory): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_memories (id, owner_id, date, title, mood, place_name, latitude, longitude, is_highlight, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        memory.id,
        memory.owner_id,
        memory.date,
        memory.title,
        memory.mood,
        memory.place_name ?? null,
        memory.latitude ?? null,
        memory.longitude ?? null,
        memory.is_highlight ? 1 : 0,
        memory.sync_status,
        memory.created_at,
        memory.updated_at,
      ],
    );
  }

  async getMemoryByDate(date: string): Promise<LocalMemory | null> {
    const row = await this.db.getFirstAsync<any>(
      `SELECT * FROM local_memories WHERE date = ?`,
      [date],
    );
    if (!row) return null;

    return {
      id: row.id,
      owner_id: row.owner_id,
      date: row.date,
      title: row.title,
      mood: row.mood,
      place_name: row.place_name ?? null,
      latitude: row.latitude ?? null,
      longitude: row.longitude ?? null,
      is_highlight: Boolean(row.is_highlight),
      sync_status: row.sync_status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  async getMemoryById(id: string): Promise<LocalMemory | null> {
    const row = await this.db.getFirstAsync<any>(
      `SELECT * FROM local_memories WHERE id = ?`,
      [id],
    );
    if (!row) return null;

    return {
      id: row.id,
      owner_id: row.owner_id,
      date: row.date,
      title: row.title,
      mood: row.mood,
      place_name: row.place_name ?? null,
      latitude: row.latitude ?? null,
      longitude: row.longitude ?? null,
      is_highlight: Boolean(row.is_highlight),
      sync_status: row.sync_status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  async getRecentMemories(limit = 10): Promise<LocalMemory[]> {
    const rows = await this.db.getAllAsync<any>(
      `SELECT * FROM local_memories ORDER BY date DESC LIMIT ${limit}`,
    );
    return rows.map((row) => ({
      id: row.id,
      owner_id: row.owner_id,
      date: row.date,
      title: row.title,
      mood: row.mood,
      place_name: row.place_name ?? null,
      latitude: row.latitude ?? null,
      longitude: row.longitude ?? null,
      is_highlight: Boolean(row.is_highlight),
      sync_status: row.sync_status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  async getAllMemories(): Promise<LocalMemory[]> {
    const rows = await this.db.getAllAsync<any>(
      `SELECT * FROM local_memories ORDER BY date DESC`,
    );
    return rows.map((row) => ({
      id: row.id,
      owner_id: row.owner_id,
      date: row.date,
      title: row.title,
      mood: row.mood,
      place_name: row.place_name ?? null,
      latitude: row.latitude ?? null,
      longitude: row.longitude ?? null,
      is_highlight: Boolean(row.is_highlight),
      sync_status: row.sync_status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  async getAllMemoryDates(): Promise<string[]> {
    const rows = await this.db.getAllAsync<{ date: string }>(
      `SELECT date FROM local_memories ORDER BY date DESC`,
    );
    return rows.map((r) => r.date);
  }

  async getItemCountsByDateForYear(year: number): Promise<Record<string, number>> {
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;
    try {
      const rows = await this.db.getAllAsync<{ date: string; item_count: number }>(
        `SELECT m.date, COUNT(i.id) as item_count
         FROM local_memories m
         LEFT JOIN local_memory_items i ON m.id = i.memory_id
         WHERE m.date >= ? AND m.date <= ?
         GROUP BY m.date`,
        [start, end],
      );
      const result: Record<string, number> = {};
      for (const r of rows) {
        result[r.date] = Math.max(1, Number(r.item_count) || 0);
      }
      return result;
    } catch {
      const memories = await this.getAllMemories();
      const result: Record<string, number> = {};
      for (const m of memories) {
        if (m.date >= start && m.date <= end) {
          result[m.date] = 1;
        }
      }
      return result;
    }
  }

  async deleteMemory(id: string): Promise<void> {
    await this.db.runAsync(`DELETE FROM local_memory_items WHERE memory_id = ?`, [id]);
    await this.db.runAsync(`DELETE FROM local_memories WHERE id = ?`, [id]);
  }

  async saveItem(item: LocalMemoryItem): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_memory_items (id, memory_id, item_type, text_content, media_path, latitude, longitude, place_name, order_index, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.memory_id,
        item.item_type,
        item.text_content,
        item.media_path,
        item.latitude,
        item.longitude,
        item.place_name,
        item.order_index,
        item.sync_status,
        item.created_at,
        item.updated_at,
      ],
    );
  }

  async getItemsByMemoryId(memoryId: string): Promise<LocalMemoryItem[]> {
    const rows = await this.db.getAllAsync<any>(
      `SELECT * FROM local_memory_items WHERE memory_id = ? ORDER BY order_index ASC`,
      [memoryId],
    );
    return rows.map((row) => ({
      id: row.id,
      memory_id: row.memory_id,
      item_type: row.item_type,
      text_content: row.text_content,
      media_path: row.media_path,
      latitude: row.latitude,
      longitude: row.longitude,
      place_name: row.place_name,
      duration_sec: row.duration_sec ?? null,
      order_index: row.order_index,
      sync_status: row.sync_status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  async deleteItem(id: string): Promise<void> {
    await this.db.runAsync(`DELETE FROM local_memory_items WHERE id = ?`, [id]);
  }

  async updateMemorySyncStatus(
    id: string,
    sync_status: LocalMemory['sync_status'],
  ): Promise<void> {
    await this.db.runAsync(
      `UPDATE local_memories SET sync_status = ?, updated_at = ? WHERE id = ?`,
      [sync_status, new Date().toISOString(), id],
    );
  }

  async updateItemSyncStatus(
    id: string,
    sync_status: LocalMemoryItem['sync_status'],
  ): Promise<void> {
    await this.db.runAsync(
      `UPDATE local_memory_items SET sync_status = ?, updated_at = ? WHERE id = ?`,
      [sync_status, new Date().toISOString(), id],
    );
  }
}

export const localMemoryRepository = new LocalMemoryRepository();
