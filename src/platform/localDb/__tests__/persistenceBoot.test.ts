import { InMemoryDatabase } from '../inMemoryDb';
import { MIGRATIONS, runLocalMigrations } from '../migrations';
import { LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';

describe('Local SQLite Migrations & Video/Media Schema (M001–M008)', () => {
  it('applies all migrations idempotently and supports video & media_source persistence', async () => {
    const db = new InMemoryDatabase();
    await runLocalMigrations(db);
    // Calling a second time must be idempotent
    await runLocalMigrations(db);

    const applied = await db.getAllAsync<{ id: number; name: string }>(
      'SELECT id, name FROM local_migrations ORDER BY id ASC',
    );
    expect(applied.length).toBe(MIGRATIONS.length);
    expect(applied.some((m) => m.name === '005_local_first_media_and_video')).toBe(true);
    expect(applied.some((m) => m.name === '006_ai_ocr_and_insights_cache')).toBe(true);
    expect(applied.some((m) => m.name === '008_memory_organization')).toBe(true);
    expect(applied.some((m) => m.name === '009_fts5_and_ai_settings')).toBe(true);
    expect(applied.some((m) => m.name === '010_voice_transcripts')).toBe(true);
    expect(applied.some((m) => m.name === '011_retention_features')).toBe(true);
    expect(applied.some((m) => m.name === '012_capture_and_packs')).toBe(true);
    expect(applied.some((m) => m.name === '013_color_cache')).toBe(true);
    expect(applied.some((m) => m.name === '014_search_indexes_and_task_fts')).toBe(true);
    expect(applied.some((m) => m.name === '015_background_job_queue')).toBe(true);
    expect(applied[applied.length - 1].name).toBe('016_shared_trips_and_face_contacts');

    const repo = new LocalMemoryRepository(db);
    const now = new Date().toISOString();

    await repo.saveMemory({
      id: 'mem-boot-1',
      owner_id: 'local_user',
      date: '2026-12-07',
      title: 'Local Persistence Check',
      mood: 'happy',
      is_highlight: true,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });

    await repo.saveItem({
      id: 'item-video-1',
      memory_id: 'mem-boot-1',
      item_type: 'video',
      text_content: 'Sunset clip',
      media_path: 'file:///storage/emulated/0/DCIM/VID_1.mp4',
      latitude: null,
      longitude: null,
      place_name: null,
      duration_sec: 24,
      size_bytes: 2048000,
      mime_type: 'video/mp4',
      media_source: 'external_gallery',
      external_asset_id: 'gallery-vid-99',
      thumbnail_path: 'file:///mock-document-directory/tapaday_media/thumbs/item-video-1.jpg',
      sha256: null,
      order_index: 0,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });

    const loaded = await repo.getItemsByMemoryId('mem-boot-1');
    expect(loaded).toHaveLength(1);
    expect(loaded[0].item_type).toBe('video');
    expect(loaded[0].duration_sec).toBe(24);
    expect(loaded[0].media_source).toBe('external_gallery');
    expect(loaded[0].external_asset_id).toBe('gallery-vid-99');
    expect(loaded[0].thumbnail_path).toContain('tapaday_media/thumbs/');

    const dedupeMatch = await repo.findItemByExternalAssetId('gallery-vid-99');
    expect(dedupeMatch?.id).toBe('item-video-1');
  });
});
