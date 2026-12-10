import * as FileSystem from 'expo-file-system/legacy';
import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import {
  LocalMemoryRepository,
  localMemoryRepository,
} from '@/src/features/memories/localMemoryRepository';
import { TaskRepository, taskRepository } from '@/src/features/tasks/taskRepository';
import {
  OrganizationRepository,
  organizationRepository,
} from '@/src/features/organization/organizationRepository';
import { photoUploadRepository } from '@/src/features/photos/photoUploadRepository';
import {
  buildZipBackupBytes,
  restoreFullZipBytes,
  uint8ArrayToBase64,
} from '../zipBackupService';
import { unzipSync, zipSync } from 'fflate';

describe('Full Portable ZIP Backup & Integrity Restore (Phase 2.1)', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('builds a ZIP with JSON + media + SHA-256 manifest and relinks media on another device', async () => {
    const samplePhotoBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
    const samplePhotoB64 = uint8ArrayToBase64(samplePhotoBytes);

    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([
      {
        id: 'mem-zip-1',
        owner_id: 'device-a',
        date: '2026-12-05',
        title: 'Old Device Trip',
        mood: 'happy',
        place_name: 'Harbor',
        is_highlight: true,
        sync_status: 'synced',
        created_at: '2026-12-05T10:00:00.000Z',
        updated_at: '2026-12-05T10:00:00.000Z',
      },
    ]);
    jest.spyOn(localMemoryRepository, 'getAllItems').mockResolvedValue([
      {
        id: 'item-zip-photo',
        memory_id: 'mem-zip-1',
        item_type: 'photo',
        text_content: 'Ferry deck',
        media_path: 'file:///old-device/tapaday_media/photos/item-zip-photo.jpg',
        latitude: null,
        longitude: null,
        place_name: null,
        media_source: 'app_folder',
        order_index: 0,
        sync_status: 'synced',
        created_at: '2026-12-05T10:00:00.000Z',
        updated_at: '2026-12-05T10:00:00.000Z',
      },
      {
        id: 'item-zip-gallery',
        memory_id: 'mem-zip-1',
        item_type: 'photo',
        text_content: 'Gallery shot',
        media_path: 'file:///DCIM/Camera/gal.jpg',
        latitude: null,
        longitude: null,
        place_name: null,
        media_source: 'external_gallery',
        order_index: 1,
        sync_status: 'synced',
        created_at: '2026-12-05T10:00:00.000Z',
        updated_at: '2026-12-05T10:00:00.000Z',
      },
    ]);
    jest.spyOn(photoUploadRepository, 'getAllUploads').mockResolvedValue([]);
    jest.spyOn(taskRepository, 'getAllTasks').mockResolvedValue([]);
    jest.spyOn(taskRepository, 'getAllHabits').mockResolvedValue([]);
    jest.spyOn(organizationRepository, 'listTags').mockResolvedValue([]);
    jest.spyOn(organizationRepository, 'getAllTaggedMemories').mockResolvedValue([]);
    jest.spyOn(organizationRepository, 'listCollections').mockResolvedValue([]);
    jest.spyOn(organizationRepository, 'getAllCollectionMemberships').mockResolvedValue([]);

    jest.spyOn(FileSystem, 'getInfoAsync').mockResolvedValue({ exists: true, size: 8 } as any);
    (FileSystem as any).readAsStringAsync = jest.fn(async (uri: string) => {
      if (uri.includes('item-zip-photo') || uri.includes('gal.jpg')) return samplePhotoB64;
      return '';
    });
    const writeMock = jest.fn(async () => {});
    (FileSystem as any).writeAsStringAsync = writeMock;
    jest.spyOn(FileSystem, 'makeDirectoryAsync').mockResolvedValue(undefined as any);

    // 1. Without gallery opt-in: only app_folder media is bundled
    const withoutGallery = await buildZipBackupBytes({ includeGalleryMedia: false });
    expect(withoutGallery.manifest.fileCount).toBe(1);
    expect(withoutGallery.manifest.files[0].archivePath).toBe('media/photos/item-zip-photo.jpg');

    // 2. With gallery opt-in: both app_folder and external_gallery media are bundled
    const withGallery = await buildZipBackupBytes({ includeGalleryMedia: true });
    expect(withGallery.manifest.fileCount).toBe(2);

    // 3. Restore onto a fresh "Device B" SQLite DB
    const dbB = new InMemoryDatabase();
    await runLocalMigrations(dbB);
    const repoB = new LocalMemoryRepository(dbB);
    const taskRepoB = new TaskRepository(dbB);
    const orgRepoB = new OrganizationRepository(dbB);

    const restored = await restoreFullZipBytes(withGallery.zipBytes, {
      dependencies: {
        memoryRepo: repoB,
        taskRepo: taskRepoB,
        organizationRepo: orgRepoB,
      },
    });

    expect(restored.success).toBe(true);
    expect(restored.verifiedIntegrity).toBe(true);
    expect(restored.importedMemories).toBe(1);
    expect(restored.restoredMediaFiles).toBe(2);

    const itemsOnB = await repoB.getItemsByMemoryId('mem-zip-1');
    expect(itemsOnB).toHaveLength(2);
    expect(itemsOnB[0].media_path).toContain('tapaday_media/photos/item-zip-photo.jpg');
    expect(itemsOnB[0].media_path).not.toContain('/old-device/');
    expect(itemsOnB[1].media_source).toBe('app_folder');

    // 4. Tamper check: corrupt a media file inside ZIP and verify restore rejects cleanly
    const entries = unzipSync(withGallery.zipBytes);
    entries['media/photos/item-zip-photo.jpg'] = new Uint8Array([9, 9, 9, 9, 9, 9, 9, 9]);
    const tamperedZip = zipSync(entries);
    const tamperedRes = await restoreFullZipBytes(tamperedZip);
    expect(tamperedRes.success).toBe(false);
    expect(tamperedRes.verifiedIntegrity).toBe(false);
    expect(tamperedRes.error).toContain('SHA-256 mismatch');
  });
});
