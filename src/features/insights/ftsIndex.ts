import { ILocalDb, localDb } from '@/src/platform/localDb';

export interface FtsMatchRow {
  memory_id: string;
  date: string;
  rank: number;
}

/**
 * Sanitizes natural-language input into a safe FTS5 MATCH query.
 * Joins unique tokens with OR + prefix match (`token*`) so multi-word
 * natural questions match partial phrases without FTS5 syntax errors.
 */
export function buildFtsMatchQuery(rawQuery: string): string {
  const cleaned = rawQuery
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const unique = Array.from(new Set(cleaned)).slice(0, 10);
  if (unique.length === 0) return '';
  return unique.map((tok) => `"${tok}"*`).join(' OR ');
}

/**
 * Synchronizes a single memory's FTS5 row after edits, OCR updates, or tag changes.
 * Safe no-op on environments without FTS5 (e.g., InMemoryDatabase in Jest).
 */
export async function syncMemoryFts(
  db: ILocalDb = localDb,
  memoryId: string,
): Promise<void> {
  if (!memoryId) return;
  try {
    await db.runAsync(`DELETE FROM local_memory_fts WHERE memory_id = ?`, [memoryId]);
    await db.runAsync(
      `INSERT INTO local_memory_fts (memory_id, date, title, body_text, ocr_text, place_name, mood, tags_text)
       SELECT
         m.id,
         m.date,
         COALESCE(m.title, ''),
         TRIM(
           COALESCE((SELECT GROUP_CONCAT(COALESCE(i.text_content, '') || ' ' || COALESCE(i.transcript_text, ''), ' ') FROM local_memory_items i WHERE i.memory_id = m.id AND (i.text_content IS NOT NULL OR i.transcript_text IS NOT NULL)), '')
           || ' ' ||
           COALESCE((SELECT GROUP_CONCAT(tk.title, ' ') FROM local_tasks tk WHERE tk.memory_date = m.date), '')
         ),
         COALESCE((SELECT GROUP_CONCAT(COALESCE(i.ocr_text, '') || ' ' || COALESCE(i.ai_context, ''), ' ') FROM local_memory_items i WHERE i.memory_id = m.id AND (i.ocr_text IS NOT NULL OR i.ai_context IS NOT NULL)), ''),
         COALESCE(m.place_name, ''),
         COALESCE(m.mood, ''),
         COALESCE((SELECT GROUP_CONCAT(t.name, ' ') FROM local_memory_tags mt JOIN local_tags t ON t.id = mt.tag_id WHERE mt.memory_id = m.id), '')
       FROM local_memories m
       WHERE m.id = ?`,
      [memoryId],
    );
  } catch {
    // Graceful no-op on non-FTS5 engines (e.g. InMemoryDatabase)
  }
}

export async function removeMemoryFromFts(
  db: ILocalDb = localDb,
  memoryId: string,
): Promise<void> {
  if (!memoryId) return;
  try {
    await db.runAsync(`DELETE FROM local_memory_fts WHERE memory_id = ?`, [memoryId]);
  } catch {
    // Graceful no-op on non-FTS5 engines
  }
}

export async function rebuildFtsIndex(db: ILocalDb = localDb): Promise<boolean> {
  try {
    await db.execAsync(`
      DELETE FROM local_memory_fts;
      INSERT INTO local_memory_fts (memory_id, date, title, body_text, ocr_text, place_name, mood, tags_text)
      SELECT
        m.id,
        m.date,
        COALESCE(m.title, ''),
        TRIM(
          COALESCE((SELECT GROUP_CONCAT(COALESCE(i.text_content, '') || ' ' || COALESCE(i.transcript_text, ''), ' ') FROM local_memory_items i WHERE i.memory_id = m.id AND (i.text_content IS NOT NULL OR i.transcript_text IS NOT NULL)), '')
          || ' ' ||
          COALESCE((SELECT GROUP_CONCAT(tk.title, ' ') FROM local_tasks tk WHERE tk.memory_date = m.date), '')
        ),
        COALESCE((SELECT GROUP_CONCAT(COALESCE(i.ocr_text, '') || ' ' || COALESCE(i.ai_context, ''), ' ') FROM local_memory_items i WHERE i.memory_id = m.id AND (i.ocr_text IS NOT NULL OR i.ai_context IS NOT NULL)), ''),
        COALESCE(m.place_name, ''),
        COALESCE(m.mood, ''),
        COALESCE((SELECT GROUP_CONCAT(t.name, ' ') FROM local_memory_tags mt JOIN local_tags t ON t.id = mt.tag_id WHERE mt.memory_id = m.id), '')
      FROM local_memories m;
    `);
    return true;
  } catch {
    return false;
  }
}

/**
 * Queries SQLite FTS5 with optional date-range filtering.
 * Returns `null` if FTS5 is unavailable (so caller uses BM25 fallback).
 */
export async function queryMemoryFts(
  db: ILocalDb,
  params: {
    query: string;
    startDate?: string | null;
    endDate?: string | null;
    limit?: number;
  },
): Promise<FtsMatchRow[] | null> {
  const ftsQuery = buildFtsMatchQuery(params.query);
  if (!ftsQuery) return null;

  const limit = Math.max(1, Math.min(200, params.limit ?? 30));
  const where: string[] = ['local_memory_fts MATCH ?'];
  const sqlParams: unknown[] = [ftsQuery];

  if (params.startDate) {
    where.push('date >= ?');
    sqlParams.push(params.startDate);
  }
  if (params.endDate) {
    where.push('date <= ?');
    sqlParams.push(params.endDate);
  }
  sqlParams.push(limit);

  try {
    const rows = await db.getAllAsync<FtsMatchRow>(
      `SELECT memory_id, date, bm25(local_memory_fts, 2.5, 2.0, 1.8, 2.2, 1.5, 1.6) AS rank
       FROM local_memory_fts
       WHERE ${where.join(' AND ')}
       ORDER BY rank ASC, date DESC
       LIMIT ?`,
      sqlParams,
    );
    return rows;
  } catch {
    return null;
  }
}
