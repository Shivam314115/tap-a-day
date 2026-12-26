import { ILocalDb, localDb } from '@/src/platform/localDb';
import { crypto } from '@/src/platform/crypto';
import { isFeatureEnabled } from '@/src/config/features';

export type BackgroundJobType =
  | 'ocr'
  | 'transcription'
  | 'color_extraction'
  | 'thumbnail'
  | 'fts_reindex'
  | 'face_match';

export type BackgroundJobStatus = 'pending' | 'processing' | 'done' | 'failed';

export interface BackgroundJobRecord {
  id: string;
  job_type: BackgroundJobType;
  entity_id: string;
  payload_json: string | null;
  status: BackgroundJobStatus;
  attempts: number;
  max_attempts: number;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export type BackgroundJobHandler = (
  job: BackgroundJobRecord,
  payload: Record<string, unknown> | null,
) => Promise<void>;

export interface BackgroundJobQueueOptions {
  db?: ILocalDb;
  throttleMs?: number;
}

export class BackgroundJobQueue {
  private db: ILocalDb;
  private throttleMs: number;
  private handlers = new Map<BackgroundJobType, BackgroundJobHandler>();
  private activeRunPromise: Promise<number> | null = null;
  private isPaused = false;
  private listeners = new Set<() => void>();

  constructor(options: BackgroundJobQueueOptions = {}) {
    this.db = options.db ?? localDb;
    this.throttleMs = options.throttleMs ?? 75;
  }

  registerHandler(jobType: BackgroundJobType, handler: BackgroundJobHandler): void {
    this.handlers.set(jobType, handler);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const cb of this.listeners) {
      try {
        cb();
      } catch {
        // Ignore subscriber error
      }
    }
  }

  pause(): void {
    this.isPaused = true;
  }

  resume(): void {
    this.isPaused = false;
    void this.processNextBatch();
  }

  async enqueue(input: {
    jobType: BackgroundJobType;
    entityId: string;
    payload?: Record<string, unknown>;
    maxAttempts?: number;
  }): Promise<BackgroundJobRecord> {
    if (input.jobType === 'face_match' && !isFeatureEnabled('onDeviceFaceMatch')) {
      const now = new Date().toISOString();
      return {
        id: 'skipped_face_match',
        job_type: 'face_match',
        entity_id: input.entityId,
        payload_json: null,
        status: 'done',
        attempts: 0,
        max_attempts: 0,
        error_message: 'Skipped: onDeviceFaceMatch disabled',
        created_at: now,
        updated_at: now,
      };
    }

    const existing = await this.db.getAllAsync<BackgroundJobRecord>(
      `SELECT * FROM local_background_jobs WHERE job_type = ? AND entity_id = ?`,
      [input.jobType, input.entityId],
    );
    const active = existing.find(
      (j) => j.status === 'pending' || j.status === 'processing',
    );
    if (active) {
      return active;
    }

    const now = new Date().toISOString();
    const record: BackgroundJobRecord = {
      id: crypto.generateUUID(),
      job_type: input.jobType,
      entity_id: input.entityId,
      payload_json: input.payload ? JSON.stringify(input.payload) : null,
      status: 'pending',
      attempts: 0,
      max_attempts: input.maxAttempts ?? 3,
      error_message: null,
      created_at: now,
      updated_at: now,
    };

    await this.db.runAsync(
      `INSERT INTO local_background_jobs (id, job_type, entity_id, payload_json, status, attempts, max_attempts, error_message, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.job_type,
        record.entity_id,
        record.payload_json,
        record.status,
        record.attempts,
        record.max_attempts,
        record.error_message,
        record.created_at,
        record.updated_at,
      ],
    );

    this.notify();
    if (!this.isPaused) {
      void this.processNextBatch();
    }
    return record;
  }

  async recoverInterruptedJobs(): Promise<number> {
    const stuck = await this.db.getAllAsync<BackgroundJobRecord>(
      `SELECT * FROM local_background_jobs WHERE status = ?`,
      ['processing'],
    );
    const now = new Date().toISOString();
    let recovered = 0;
    for (const job of stuck) {
      const nextStatus: BackgroundJobStatus =
        job.attempts >= job.max_attempts ? 'failed' : 'pending';
      await this.db.runAsync(
        `UPDATE local_background_jobs SET status = ?, updated_at = ? WHERE id = ?`,
        [nextStatus, now, job.id],
      );
      recovered++;
    }
    if (recovered > 0) {
      this.notify();
    }
    return recovered;
  }

  async recoverAndResume(): Promise<void> {
    await this.recoverInterruptedJobs();
    if (!this.isPaused) {
      await this.processNextBatch();
    }
  }

  async getCounts(): Promise<Record<BackgroundJobStatus, number>> {
    const rows = await this.db.getAllAsync<{ status: BackgroundJobStatus }>(
      `SELECT status FROM local_background_jobs`,
    );
    const counts: Record<BackgroundJobStatus, number> = {
      pending: 0,
      processing: 0,
      done: 0,
      failed: 0,
    };
    for (const r of rows) {
      if (r.status in counts) {
        counts[r.status]++;
      }
    }
    return counts;
  }

  private async yieldToUi(): Promise<void> {
    if (this.throttleMs <= 0) return;
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          setTimeout(resolve, this.throttleMs);
        });
      } else {
        setTimeout(resolve, this.throttleMs);
      }
    });
  }

  async processNextBatch(maxJobs = 20): Promise<number> {
    if (this.isPaused) return 0;
    if (this.activeRunPromise) {
      return this.activeRunPromise;
    }

    const run = async (): Promise<number> => {
      let processed = 0;

      while (!this.isPaused && processed < maxJobs) {
        const pending = await this.db.getAllAsync<BackgroundJobRecord>(
          `SELECT * FROM local_background_jobs WHERE status = ? ORDER BY created_at ASC LIMIT 1`,
          ['pending'],
        );
        const job = pending[0];
        if (!job) break;

        if (job.job_type === 'face_match' && !isFeatureEnabled('onDeviceFaceMatch')) {
          await this.db.runAsync(
            `UPDATE local_background_jobs SET status = ?, error_message = ?, updated_at = ? WHERE id = ?`,
            ['done', 'Skipped: onDeviceFaceMatch disabled', new Date().toISOString(), job.id],
          );
          continue;
        }

        const handler = this.handlers.get(job.job_type);
        if (!handler) {
          break;
        }

        const nextAttempts = Number(job.attempts || 0) + 1;
        const startIso = new Date().toISOString();
        await this.db.runAsync(
          `UPDATE local_background_jobs SET status = ?, attempts = ?, updated_at = ? WHERE id = ?`,
          ['processing', nextAttempts, startIso, job.id],
        );

        let payload: Record<string, unknown> | null = null;
        if (job.payload_json) {
          try {
            payload = JSON.parse(job.payload_json) as Record<string, unknown>;
          } catch {
            payload = null;
          }
        }

        try {
          await handler({ ...job, attempts: nextAttempts }, payload);
          await this.db.runAsync(
            `UPDATE local_background_jobs SET status = ?, error_message = ?, updated_at = ? WHERE id = ?`,
            ['done', null, new Date().toISOString(), job.id],
          );
        } catch (err: any) {
          const finalStatus: BackgroundJobStatus =
            nextAttempts >= job.max_attempts ? 'failed' : 'pending';
          await this.db.runAsync(
            `UPDATE local_background_jobs SET status = ?, error_message = ?, updated_at = ? WHERE id = ?`,
            [
              finalStatus,
              err?.message ? String(err.message) : 'Job execution failed',
              new Date().toISOString(),
              job.id,
            ],
          );
        }

        processed++;
        this.notify();
        await this.yieldToUi();
      }

      return processed;
    };

    this.activeRunPromise = run().finally(() => {
      this.activeRunPromise = null;
    });
    return this.activeRunPromise;
  }
}

export const backgroundJobQueue = new BackgroundJobQueue();
