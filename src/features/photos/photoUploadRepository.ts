import { localDb, ILocalDb } from '@/src/platform/localDb';

export type UploadStatus = 'local' | 'pending' | 'uploading' | 'synced' | 'failed';

export interface LocalMediaUpload {
  id: string;
  item_id: string;
  memory_id: string;
  local_uri: string;
  storage_path: string;
  status: UploadStatus;
  size_bytes: number;
  error: string | null;
  created_at: string;
  updated_at: string;
}

export class PhotoUploadRepository {
  constructor(private db: ILocalDb = localDb) {}

  async insertUpload(upload: LocalMediaUpload): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_media_uploads (id, item_id, memory_id, local_uri, storage_path, status, size_bytes, error, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        upload.id,
        upload.item_id,
        upload.memory_id,
        upload.local_uri,
        upload.storage_path,
        upload.status,
        upload.size_bytes,
        upload.error,
        upload.created_at,
        upload.updated_at,
      ],
    );
  }

  async getUploadById(id: string): Promise<LocalMediaUpload | null> {
    const row = await this.db.getFirstAsync<LocalMediaUpload>(
      `SELECT * FROM local_media_uploads WHERE id = ?`,
      [id],
    );
    return row ?? null;
  }

  async getUploadByItemId(itemId: string): Promise<LocalMediaUpload | null> {
    const row = await this.db.getFirstAsync<LocalMediaUpload>(
      `SELECT * FROM local_media_uploads WHERE item_id = ?`,
      [itemId],
    );
    return row ?? null;
  }

  async getUploadsByMemoryId(memoryId: string): Promise<LocalMediaUpload[]> {
    const rows = await this.db.getAllAsync<LocalMediaUpload>(
      `SELECT * FROM local_media_uploads WHERE memory_id = ? ORDER BY created_at ASC`,
      [memoryId],
    );
    return rows;
  }

  async getPendingUploads(): Promise<LocalMediaUpload[]> {
    const rows = await this.db.getAllAsync<LocalMediaUpload>(
      `SELECT * FROM local_media_uploads WHERE status = 'pending' ORDER BY created_at ASC`,
    );
    return rows;
  }

  async getAllUploads(): Promise<LocalMediaUpload[]> {
    const rows = await this.db.getAllAsync<LocalMediaUpload>(
      `SELECT * FROM local_media_uploads ORDER BY created_at ASC`,
    );
    return rows;
  }

  async updateStatus(
    id: string,
    status: UploadStatus,
    error: string | null = null,
  ): Promise<void> {
    await this.db.runAsync(
      `UPDATE local_media_uploads SET status = ?, error = ?, updated_at = ? WHERE id = ?`,
      [status, error, new Date().toISOString(), id],
    );
  }

  async getTotalStorageUsed(): Promise<number> {
    const rows = await this.db.getAllAsync<LocalMediaUpload>(
      `SELECT * FROM local_media_uploads`,
    );
    return rows.reduce((acc, row) => acc + (Number(row.size_bytes) || 0), 0);
  }

  async deleteUpload(id: string): Promise<void> {
    await this.db.runAsync(`DELETE FROM local_media_uploads WHERE id = ?`, [id]);
  }
}

export const photoUploadRepository = new PhotoUploadRepository();
