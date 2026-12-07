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

export type LocalItemType = 'text' | 'photo' | 'video' | 'voice' | 'place';
export type MediaSourceType = 'app_folder' | 'external_gallery';

export interface LocalMemoryItem {
  id: string;
  memory_id: string;
  item_type: LocalItemType;
  text_content: string | null;
  media_path: string | null;
  latitude: number | null;
  longitude: number | null;
  place_name: string | null;
  duration_sec?: number | null;
  size_bytes?: number;
  mime_type?: string | null;
  media_source?: MediaSourceType;
  external_asset_id?: string | null;
  thumbnail_path?: string | null;
  sha256?: string | null;
  order_index: number;
  sync_status: 'synced' | 'pending_insert' | 'pending_update' | 'pending_delete';
  created_at: string;
  updated_at: string;
}

export interface SearchFilterOptions {
  query?: string;
  year?: number;
  date?: string;
  mood?: string;
  place?: string;
  isHighlightOnly?: boolean;
}

export interface LocalSearchResult {
  id: string;
  date: string;
  title: string | null;
  mood: string | null;
  place_name: string | null;
  is_highlight: boolean;
  snippet?: string | null;
  has_photo: boolean;
  has_video?: boolean;
  has_voice: boolean;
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

  private mapItemRow(row: any): LocalMemoryItem {
    return {
      id: row.id,
      memory_id: row.memory_id,
      item_type: row.item_type,
      text_content: row.text_content ?? null,
      media_path: row.media_path ?? null,
      latitude: row.latitude ?? null,
      longitude: row.longitude ?? null,
      place_name: row.place_name ?? null,
      duration_sec: row.duration_sec ?? null,
      size_bytes: Number(row.size_bytes) || 0,
      mime_type: row.mime_type ?? null,
      media_source: row.media_source ?? 'app_folder',
      external_asset_id: row.external_asset_id ?? null,
      thumbnail_path: row.thumbnail_path ?? null,
      sha256: row.sha256 ?? null,
      order_index: row.order_index ?? 0,
      sync_status: row.sync_status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  async saveItem(item: LocalMemoryItem): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_memory_items (id, memory_id, item_type, text_content, media_path, latitude, longitude, place_name, duration_sec, size_bytes, mime_type, media_source, external_asset_id, thumbnail_path, sha256, order_index, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.memory_id,
        item.item_type,
        item.text_content,
        item.media_path,
        item.latitude,
        item.longitude,
        item.place_name,
        item.duration_sec ?? null,
        item.size_bytes ?? 0,
        item.mime_type ?? null,
        item.media_source ?? 'app_folder',
        item.external_asset_id ?? null,
        item.thumbnail_path ?? null,
        item.sha256 ?? null,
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
    return rows.map((row) => this.mapItemRow(row));
  }

  async getAllItems(): Promise<LocalMemoryItem[]> {
    const rows = await this.db.getAllAsync<any>(
      `SELECT * FROM local_memory_items ORDER BY created_at DESC`,
    );
    return rows.map((row) => this.mapItemRow(row));
  }

  async findItemByExternalAssetId(externalAssetId: string): Promise<LocalMemoryItem | null> {
    if (!externalAssetId) return null;
    const row = await this.db.getFirstAsync<any>(
      `SELECT * FROM local_memory_items WHERE external_asset_id = ? LIMIT 1`,
      [externalAssetId],
    );
    return row ? this.mapItemRow(row) : null;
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

  async searchMemories(filters: SearchFilterOptions = {}): Promise<LocalSearchResult[]> {
    const { query, year, date, mood, place, isHighlightOnly } = filters;

    const whereClauses: string[] = [];
    const params: any[] = [];

    if (date) {
      whereClauses.push('m.date = ?');
      params.push(date);
    } else if (year) {
      whereClauses.push('m.date >= ? AND m.date <= ?');
      params.push(`${year}-01-01`);
      params.push(`${year}-12-31`);
    }

    if (mood) {
      whereClauses.push('m.mood = ?');
      params.push(mood);
    }

    if (place && place.trim().length > 0) {
      const p = `%${place.trim()}%`;
      whereClauses.push(
        '(m.place_name LIKE ? OR EXISTS (SELECT 1 FROM local_memory_items i WHERE i.memory_id = m.id AND i.place_name LIKE ?))',
      );
      params.push(p, p);
    }

    if (isHighlightOnly) {
      whereClauses.push('m.is_highlight = 1');
    }

    if (query && query.trim().length > 0) {
      const q = `%${query.trim()}%`;
      whereClauses.push(
        '(m.title LIKE ? OR m.date LIKE ? OR m.place_name LIKE ? OR EXISTS (SELECT 1 FROM local_memory_items i WHERE i.memory_id = m.id AND (i.text_content LIKE ? OR i.place_name LIKE ?)))',
      );
      params.push(q, q, q, q, q);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const sql = `SELECT m.* FROM local_memories m ${whereSql} ORDER BY m.date DESC`;

    const rows = await this.db.getAllAsync<any>(sql, params);

    const results: LocalSearchResult[] = [];
    for (const row of rows) {
      const items = await this.getItemsByMemoryId(row.id);
      let snippet: string | null = null;
      let hasPhoto = false;
      let hasVideo = false;
      let hasVoice = false;

      for (const item of items) {
        if (item.item_type === 'photo') hasPhoto = true;
        if (item.item_type === 'video') hasVideo = true;
        if (item.item_type === 'voice') hasVoice = true;

        if (query && item.text_content && !snippet) {
          const lowerText = item.text_content.toLowerCase();
          const lowerQ = query.toLowerCase();
          const matchIdx = lowerText.indexOf(lowerQ);
          if (matchIdx !== -1) {
            const start = Math.max(0, matchIdx - 20);
            const end = Math.min(item.text_content.length, matchIdx + query.length + 40);
            const prefix = start > 0 ? '...' : '';
            const suffix = end < item.text_content.length ? '...' : '';
            snippet = `${prefix}${item.text_content.substring(start, end).trim()}${suffix}`;
          }
        }
      }

      if (!snippet) {
        const firstText = items.find((i) => i.item_type === 'text' && i.text_content);
        if (firstText?.text_content) {
          snippet =
            firstText.text_content.length > 80
              ? `${firstText.text_content.substring(0, 80).trim()}...`
              : firstText.text_content;
        }
      }

      results.push({
        id: row.id,
        date: row.date,
        title: row.title ?? null,
        mood: row.mood ?? null,
        place_name: row.place_name ?? null,
        is_highlight: Boolean(row.is_highlight),
        snippet,
        has_photo: hasPhoto,
        has_video: hasVideo,
        has_voice: hasVoice,
      });
    }

    return results;
  }
}

export const localMemoryRepository = new LocalMemoryRepository();
