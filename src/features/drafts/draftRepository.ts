import { localDb, ILocalDb } from '@/src/platform/localDb';

export interface LocalDraft {
  id: string;
  date: string; // YYYY-MM-DD
  title: string | null;
  mood: string | null;
  text_content: string | null;
  is_highlight: boolean;
  updated_at: string;
}

export class DraftRepository {
  constructor(private db: ILocalDb = localDb) {}

  async saveDraft(draft: LocalDraft): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_drafts (id, date, title, mood, text_content, is_highlight, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        draft.id,
        draft.date,
        draft.title,
        draft.mood,
        draft.text_content,
        draft.is_highlight ? 1 : 0,
        draft.updated_at,
      ],
    );
  }

  async getDraftByDate(date: string): Promise<LocalDraft | null> {
    const row = await this.db.getFirstAsync<any>(
      `SELECT * FROM local_drafts WHERE date = ?`,
      [date],
    );
    if (!row) return null;

    return {
      id: row.id,
      date: row.date,
      title: row.title,
      mood: row.mood,
      text_content: row.text_content,
      is_highlight: Boolean(row.is_highlight),
      updated_at: row.updated_at,
    };
  }

  async deleteDraft(date: string): Promise<void> {
    await this.db.runAsync(`DELETE FROM local_drafts WHERE date = ?`, [date]);
  }

  async getAllDrafts(): Promise<LocalDraft[]> {
    const rows = await this.db.getAllAsync<any>(
      `SELECT * FROM local_drafts ORDER BY date DESC`,
    );
    return rows.map((row) => ({
      id: row.id,
      date: row.date,
      title: row.title,
      mood: row.mood,
      text_content: row.text_content,
      is_highlight: Boolean(row.is_highlight),
      updated_at: row.updated_at,
    }));
  }
}

export const draftRepository = new DraftRepository();
