import { localDb, ILocalDb } from '@/src/platform/localDb';
import {
  buildFtsMatchQuery,
  removeMemoryFromFts,
  syncMemoryFts,
} from '@/src/features/insights/ftsIndex';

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
  is_pinned?: boolean;
  sync_status: 'synced' | 'pending_insert' | 'pending_update' | 'pending_delete';
  created_at: string;
  updated_at: string;
}

export type LocalItemType = 'text' | 'photo' | 'video' | 'voice' | 'place';
export type MediaSourceType = 'app_folder' | 'external_gallery';
export type OcrStatusType = 'none' | 'pending' | 'done' | 'failed';
export type TranscriptStatusType = 'none' | 'pending' | 'processing' | 'done' | 'failed';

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
  ocr_text?: string | null;
  ocr_status?: OcrStatusType;
  ocr_updated_at?: string | null;
  ai_context?: string | null;
  transcript_text?: string | null;
  transcript_status?: TranscriptStatusType;
  transcript_updated_at?: string | null;
  pos_x?: number | null;
  pos_y?: number | null;
  item_meta?: string | null;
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
  limit?: number;
  offset?: number;
}

export interface LocalSearchResult {
  id: string;
  date: string;
  title: string | null;
  mood: string | null;
  place_name: string | null;
  is_highlight: boolean;
  is_pinned?: boolean;
  snippet?: string | null;
  has_photo: boolean;
  has_video?: boolean;
  has_voice: boolean;
}

export class LocalMemoryRepository {
  constructor(private db: ILocalDb = localDb) {}

  getDatabase(): ILocalDb {
    return this.db;
  }

  async getActiveSealedMemoryIds(todayStr?: string): Promise<Set<string>> {
    try {
      const d = todayStr ?? new Date().toISOString().slice(0, 10);
      const rows = await this.db.getAllAsync<{
        memory_id: string;
        unlock_date: string;
        unlocked_at: string | null;
      }>(`SELECT memory_id, unlock_date, unlocked_at FROM local_capsules`);
      const sealed = new Set<string>();
      for (const r of rows) {
        if (!r.unlocked_at && r.unlock_date > d) {
          sealed.add(r.memory_id);
        }
      }
      return sealed;
    } catch {
      return new Set<string>();
    }
  }

  async saveMemory(memory: LocalMemory): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_memories (id, owner_id, date, title, mood, place_name, latitude, longitude, is_highlight, is_pinned, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        memory.is_pinned ? 1 : 0,
        memory.sync_status,
        memory.created_at,
        memory.updated_at,
      ],
    );
    await syncMemoryFts(this.db, memory.id);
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
      is_pinned: Boolean(row.is_pinned),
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
    const sealedIds = await this.getActiveSealedMemoryIds();
    const fetchLimit = limit + sealedIds.size;
    const rows = await this.db.getAllAsync<any>(
      `SELECT * FROM local_memories ORDER BY date DESC LIMIT ${fetchLimit}`,
    );
    return rows
      .filter((row) => !sealedIds.has(row.id))
      .slice(0, limit)
      .map((row) => ({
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
    await this.db.runAsync(`DELETE FROM local_memory_tags WHERE memory_id = ?`, [id]);
    await this.db.runAsync(`DELETE FROM local_collection_memories WHERE memory_id = ?`, [id]);
    await this.db.runAsync(`DELETE FROM local_memory_items WHERE memory_id = ?`, [id]);
    await this.db.runAsync(`DELETE FROM local_memories WHERE id = ?`, [id]);
    await removeMemoryFromFts(this.db, id);
  }

  async setPinned(id: string, isPinned: boolean): Promise<void> {
    await this.db.runAsync(
      `UPDATE local_memories SET is_pinned = ?, updated_at = ? WHERE id = ?`,
      [isPinned ? 1 : 0, new Date().toISOString(), id],
    );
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
      ocr_text: row.ocr_text ?? null,
      ocr_status: (row.ocr_status as OcrStatusType) ?? 'none',
      ocr_updated_at: row.ocr_updated_at ?? null,
      ai_context: row.ai_context ?? null,
      transcript_text: row.transcript_text ?? null,
      transcript_status: (row.transcript_status as TranscriptStatusType) ?? 'none',
      transcript_updated_at: row.transcript_updated_at ?? null,
      pos_x: typeof row.pos_x === 'number' ? row.pos_x : null,
      pos_y: typeof row.pos_y === 'number' ? row.pos_y : null,
      item_meta: row.item_meta ?? null,
      order_index: row.order_index ?? 0,
      sync_status: row.sync_status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  async saveItem(item: LocalMemoryItem): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_memory_items (id, memory_id, item_type, text_content, media_path, latitude, longitude, place_name, duration_sec, size_bytes, mime_type, media_source, external_asset_id, thumbnail_path, sha256, ocr_text, ocr_status, ocr_updated_at, ai_context, transcript_text, transcript_status, transcript_updated_at, pos_x, pos_y, item_meta, order_index, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        item.ocr_text ?? null,
        item.ocr_status ?? 'none',
        item.ocr_updated_at ?? null,
        item.ai_context ?? null,
        item.transcript_text ?? null,
        item.transcript_status ?? 'none',
        item.transcript_updated_at ?? null,
        item.pos_x ?? null,
        item.pos_y ?? null,
        item.item_meta ?? null,
        item.order_index,
        item.sync_status,
        item.created_at,
        item.updated_at,
      ],
    );
    await syncMemoryFts(this.db, item.memory_id);
  }

  async updateItemTranscript(
    id: string,
    transcriptText: string | null,
    status: TranscriptStatusType,
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `UPDATE local_memory_items SET transcript_text = ?, transcript_status = ?, transcript_updated_at = ?, updated_at = ? WHERE id = ?`,
      [transcriptText, status, now, now, id],
    );
    const updated = await this.getItemById(id);
    if (updated?.memory_id) {
      await syncMemoryFts(this.db, updated.memory_id);
    }
  }

  async getPendingVoiceItems(): Promise<LocalMemoryItem[]> {
    const items = await this.getAllItems();
    return items.filter(
      (item) =>
        item.item_type === 'voice' &&
        Boolean(item.media_path) &&
        (item.transcript_status === 'pending' ||
          item.transcript_status === 'processing' ||
          item.transcript_status === 'none' ||
          !item.transcript_status),
    );
  }

  async updateItemOcr(
    id: string,
    ocrText: string | null,
    ocrStatus: OcrStatusType,
    aiContext?: string | null,
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `UPDATE local_memory_items SET ocr_text = ?, ocr_status = ?, ocr_updated_at = ?, ai_context = ?, updated_at = ? WHERE id = ?`,
      [ocrText, ocrStatus, now, aiContext ?? null, now, id],
    );
    const updated = await this.getItemById(id);
    if (updated?.memory_id) {
      await syncMemoryFts(this.db, updated.memory_id);
    }
  }

  async updateItemCanvasPosition(
    id: string,
    posX: number,
    posY: number,
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `UPDATE local_memory_items SET pos_x = ?, pos_y = ?, updated_at = ? WHERE id = ?`,
      [Math.round(posX), Math.round(posY), now, id],
    );
  }

  async getUnindexedPhotoItems(): Promise<LocalMemoryItem[]> {
    const items = await this.getAllItems();
    return items.filter(
      (item) =>
        item.item_type === 'photo' &&
        Boolean(item.media_path) &&
        (!item.ocr_status || item.ocr_status === 'none' || item.ocr_status === 'failed'),
    );
  }

  async getItemsByMemoryId(memoryId: string): Promise<LocalMemoryItem[]> {
    const rows = await this.db.getAllAsync<any>(
      `SELECT * FROM local_memory_items WHERE memory_id = ? ORDER BY order_index ASC`,
      [memoryId],
    );
    return rows.map((row) => this.mapItemRow(row));
  }

  async getItemsByMemoryIds(
    memoryIds: string[],
  ): Promise<Map<string, LocalMemoryItem[]>> {
    const grouped = new Map<string, LocalMemoryItem[]>();
    if (!memoryIds.length) return grouped;

    const uniqueIds = Array.from(new Set(memoryIds));
    const isInMemory = typeof (this.db as any).reset === 'function';
    if (isInMemory) {
      for (const id of uniqueIds) {
        grouped.set(id, await this.getItemsByMemoryId(id));
      }
      return grouped;
    }

    const CHUNK = 400;
    for (let i = 0; i < uniqueIds.length; i += CHUNK) {
      const slice = uniqueIds.slice(i, i + CHUNK);
      const placeholders = slice.map(() => '?').join(', ');
      const rows = await this.db.getAllAsync<any>(
        `SELECT * FROM local_memory_items WHERE memory_id IN (${placeholders}) ORDER BY memory_id ASC, order_index ASC`,
        slice,
      );
      for (const row of rows) {
        const mapped = this.mapItemRow(row);
        const bucket = grouped.get(mapped.memory_id);
        if (bucket) bucket.push(mapped);
        else grouped.set(mapped.memory_id, [mapped]);
      }
    }

    return grouped;
  }

  async getItemById(id: string): Promise<LocalMemoryItem | null> {
    const row = await this.db.getFirstAsync<any>(
      `SELECT * FROM local_memory_items WHERE id = ?`,
      [id],
    );
    return row ? this.mapItemRow(row) : null;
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
    const existing = await this.getItemById(id);
    await this.db.runAsync(`DELETE FROM local_memory_items WHERE id = ?`, [id]);
    if (existing?.memory_id) {
      await syncMemoryFts(this.db, existing.memory_id);
    }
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
    const { query, year, date, mood, place, isHighlightOnly, limit, offset } = filters;

    const isInMemory = typeof (this.db as any).reset === 'function';
    const sealedIds = await this.getActiveSealedMemoryIds();
    const trimmedQuery = query?.trim() || '';
    let rows: any[] = [];

    if (!isInMemory) {
      const whereClauses: string[] = [];
      const params: any[] = [];

      if (date) {
        whereClauses.push('m.date = ?');
        params.push(date);
      } else if (year) {
        whereClauses.push('m.date >= ? AND m.date <= ?');
        params.push(`${year}-01-01`, `${year}-12-31`);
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

      let usedFts = false;
      if (trimmedQuery.length > 0) {
        const ftsMatch = buildFtsMatchQuery(trimmedQuery);
        if (ftsMatch) {
          usedFts = true;
          whereClauses.push(
            'm.id IN (SELECT memory_id FROM local_memory_fts WHERE local_memory_fts MATCH ?)',
          );
          params.push(ftsMatch);
        } else {
          const q = `%${trimmedQuery}%`;
          whereClauses.push(
            '(m.title LIKE ? OR m.date LIKE ? OR m.place_name LIKE ? OR EXISTS (SELECT 1 FROM local_memory_items i WHERE i.memory_id = m.id AND (i.text_content LIKE ? OR i.place_name LIKE ? OR i.ocr_text LIKE ? OR i.ai_context LIKE ? OR i.transcript_text LIKE ?)))',
          );
          params.push(q, q, q, q, q, q, q, q);
        }
      }

      const effectiveLimit =
        typeof limit === 'number' && limit > 0 ? limit + sealedIds.size : 150 + sealedIds.size;
      const effectiveOffset = Math.max(0, offset ?? 0);
      const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
      const sql = `SELECT m.* FROM local_memories m ${whereSql} ORDER BY m.date DESC LIMIT ? OFFSET ?`;

      try {
        rows = await this.db.getAllAsync<any>(sql, [...params, effectiveLimit, effectiveOffset]);
      } catch {
        if (usedFts && trimmedQuery.length > 0) {
          const q = `%${trimmedQuery}%`;
          const fallbackWhere = whereClauses
            .filter((c) => !c.includes('local_memory_fts'))
            .concat(
              '(m.title LIKE ? OR m.date LIKE ? OR m.place_name LIKE ? OR EXISTS (SELECT 1 FROM local_memory_items i WHERE i.memory_id = m.id AND (i.text_content LIKE ? OR i.place_name LIKE ? OR i.ocr_text LIKE ? OR i.ai_context LIKE ? OR i.transcript_text LIKE ?)))',
            );
          const nonFtsParams = params.slice(0, params.length - 1);
          const fallbackSql = `SELECT m.* FROM local_memories m WHERE ${fallbackWhere.join(' AND ')} ORDER BY m.date DESC LIMIT ? OFFSET ?`;
          rows = await this.db.getAllAsync<any>(fallbackSql, [
            ...nonFtsParams,
            q,
            q,
            q,
            q,
            q,
            q,
            q,
            q,
            effectiveLimit,
            effectiveOffset,
          ]);
        }
      }
    } else {
      const allMems = await this.getAllMemories();
      rows = allMems.filter((m) => {
        if (date && m.date !== date) return false;
        if (!date && year && !m.date.startsWith(`${year}-`)) return false;
        if (mood && m.mood !== mood) return false;
        if (isHighlightOnly && !m.is_highlight) return false;
        return true;
      });
    }

    const unsealedRows = rows.filter((row) => !sealedIds.has(row.id));
    const cappedRows =
      typeof limit === 'number' && limit > 0 ? unsealedRows.slice(0, limit) : unsealedRows;
    const itemsByMemoryId = await this.getItemsByMemoryIds(cappedRows.map((r) => r.id));

    const results: LocalSearchResult[] = [];
    for (const row of cappedRows) {
      const items = itemsByMemoryId.get(row.id) ?? [];

      if (isInMemory) {
        if (place && place.trim().length > 0) {
          const lowerP = place.trim().toLowerCase();
          const hasPlaceMatch =
            row.place_name?.toLowerCase().includes(lowerP) ||
            items.some((i) => i.place_name?.toLowerCase().includes(lowerP));
          if (!hasPlaceMatch) continue;
        }
        if (trimmedQuery.length > 0) {
          const lowerQ = trimmedQuery.toLowerCase();
          const memMatch =
            row.title?.toLowerCase().includes(lowerQ) ||
            row.date.toLowerCase().includes(lowerQ) ||
            row.place_name?.toLowerCase().includes(lowerQ) ||
            items.some(
              (i) =>
                i.text_content?.toLowerCase().includes(lowerQ) ||
                i.place_name?.toLowerCase().includes(lowerQ) ||
                i.ocr_text?.toLowerCase().includes(lowerQ) ||
                i.ai_context?.toLowerCase().includes(lowerQ) ||
                i.transcript_text?.toLowerCase().includes(lowerQ),
            );
          if (!memMatch) continue;
        }
      }

      let snippet: string | null = null;
      let hasPhoto = false;
      let hasVideo = false;
      let hasVoice = false;

      for (const item of items) {
        if (item.item_type === 'photo') hasPhoto = true;
        if (item.item_type === 'video') hasVideo = true;
        if (item.item_type === 'voice') hasVoice = true;

        if (trimmedQuery && !snippet) {
          const lowerQ = trimmedQuery.toLowerCase();
          if (item.text_content) {
            const lowerText = item.text_content.toLowerCase();
            const matchIdx = lowerText.indexOf(lowerQ);
            if (matchIdx !== -1) {
              const start = Math.max(0, matchIdx - 20);
              const end = Math.min(item.text_content.length, matchIdx + trimmedQuery.length + 40);
              const prefix = start > 0 ? '...' : '';
              const suffix = end < item.text_content.length ? '...' : '';
              snippet = `${prefix}${item.text_content.substring(start, end).trim()}${suffix}`;
            }
          }
          if (!snippet && (item.ai_context || item.ocr_text)) {
            const visualText = item.ai_context || item.ocr_text || '';
            const lowerVis = visualText.toLowerCase();
            const visIdx = lowerVis.indexOf(lowerQ);
            if (visIdx !== -1) {
              const start = Math.max(0, visIdx - 16);
              const end = Math.min(visualText.length, visIdx + trimmedQuery.length + 46);
              const prefix = start > 0 ? '...' : '';
              const suffix = end < visualText.length ? '...' : '';
              snippet = `Photo context: ${prefix}${visualText.substring(start, end).trim()}${suffix}`;
            }
          }
          if (!snippet && item.transcript_text) {
            const trText = item.transcript_text;
            const lowerTr = trText.toLowerCase();
            const trIdx = lowerTr.indexOf(lowerQ);
            if (trIdx !== -1) {
              const start = Math.max(0, trIdx - 16);
              const end = Math.min(trText.length, trIdx + trimmedQuery.length + 46);
              const prefix = start > 0 ? '...' : '';
              const suffix = end < trText.length ? '...' : '';
              snippet = `Voice transcript: ${prefix}${trText.substring(start, end).trim()}${suffix}`;
            }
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
        is_pinned: Boolean(row.is_pinned),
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
