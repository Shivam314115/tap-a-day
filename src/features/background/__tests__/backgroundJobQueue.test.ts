import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { BackgroundJobQueue } from '../backgroundJobQueue';

describe('BackgroundJobQueue (Phase 6 persistent resumable jobs)', () => {
  it('enqueues, deduplicates active jobs, executes serially, and recovers stuck jobs', async () => {
    const db = new InMemoryDatabase();
    await runLocalMigrations(db);
    const queue = new BackgroundJobQueue({ db, throttleMs: 0 });

    const seen: string[] = [];
    queue.registerHandler('thumbnail', async (job) => {
      seen.push(`${job.job_type}:${job.entity_id}`);
    });
    queue.registerHandler('ocr', async (job) => {
      if (job.attempts === 1) {
        throw new Error('Transient OCR failure');
      }
      seen.push(`${job.job_type}:${job.entity_id}:attempt${job.attempts}`);
    });

    queue.pause();
    const first = await queue.enqueue({ jobType: 'thumbnail', entityId: 'item-1' });
    const dup = await queue.enqueue({ jobType: 'thumbnail', entityId: 'item-1' });
    expect(dup.id).toBe(first.id);

    // Simulate a job that was left in 'processing' when process crashed
    const stuck = await queue.enqueue({ jobType: 'fts_reindex', entityId: 'mem-1' });
    await db.runAsync(
      `UPDATE local_background_jobs SET status = ? WHERE id = ?`,
      ['processing', stuck.id],
    );
    queue.registerHandler('fts_reindex', async (job) => {
      seen.push(`fts:${job.entity_id}`);
    });

    await queue.enqueue({ jobType: 'ocr', entityId: 'photo-1', maxAttempts: 2 });

    const recovered = await queue.recoverInterruptedJobs();
    expect(recovered).toBe(1);
    queue.resume();
    await queue.processNextBatch(10);
    // Run once more so the retried pending OCR job finishes
    await queue.processNextBatch(10);

    expect(seen).toContain('thumbnail:item-1');
    expect(seen).toContain('fts:mem-1');
    expect(seen).toContain('ocr:photo-1:attempt2');

    const counts = await queue.getCounts();
    expect(counts.done).toBe(3);
    expect(counts.failed).toBe(0);
  });
});
