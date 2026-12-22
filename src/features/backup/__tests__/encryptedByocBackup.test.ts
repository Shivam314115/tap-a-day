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
  decryptBackupEnvelope,
  encryptBackupEnvelope,
  isEncryptedBackupEnvelope,
} from '../encryptedZipCrypto';
import {
  buildZipBackupBytes,
  restoreFullZipBytes,
  uint8ArrayToBase64,
} from '../zipBackupService';
import {
  GOOGLE_DRIVE_APPDATA_SCOPE,
  GoogleDriveAppDataProvider,
} from '../googleDriveBackupProvider';

describe('Phase 5: Zero-Knowledge AES-GCM Backups & BYOC Google Drive AppData', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('encrypts/decrypts deterministically across WebCrypto Subtle and pure-TS AES-256-GCM fallback', async () => {
    const samplePayload = new Uint8Array([80, 75, 3, 4, 10, 20, 30, 40, 50, 99, 120]);
    const salt = new Uint8Array(16).fill(7);
    const iv = new Uint8Array(12).fill(9);

    const webEncrypted = await encryptBackupEnvelope(samplePayload, 'butterscotch-otter-42', {
      iterations: 200,
      salt,
      iv,
      forcePureFallback: false,
    });
    expect(isEncryptedBackupEnvelope(webEncrypted)).toBe(true);

    // Pure-TS fallback decrypts ciphertext produced by WebCrypto
    const pureDecrypted = await decryptBackupEnvelope(webEncrypted, 'butterscotch-otter-42', {
      forcePureFallback: true,
    });
    expect(Array.from(pureDecrypted)).toEqual(Array.from(samplePayload));

    // Pure-TS fallback encrypts identically so WebCrypto decrypts it too
    const pureEncrypted = await encryptBackupEnvelope(samplePayload, 'butterscotch-otter-42', {
      iterations: 200,
      salt,
      iv,
      forcePureFallback: true,
    });
    expect(Array.from(pureEncrypted)).toEqual(Array.from(webEncrypted));

    const webDecrypted = await decryptBackupEnvelope(pureEncrypted, 'butterscotch-otter-42', {
      forcePureFallback: false,
    });
    expect(Array.from(webDecrypted)).toEqual(Array.from(samplePayload));

    // Rejects wrong passphrase
    await expect(decryptBackupEnvelope(webEncrypted, 'wrong-passphrase')).rejects.toThrow(
      /Incorrect passphrase/,
    );

    // Rejects tampered ciphertext bit
    const tampered = new Uint8Array(webEncrypted);
    tampered[tampered.length - 1] ^= 0xff;
    await expect(decryptBackupEnvelope(tampered, 'butterscotch-otter-42')).rejects.toThrow(
      /Incorrect passphrase|corrupted/,
    );
  });

  it('roundtrips encrypted ZIP backup through restoreFullZipBytes with integrity check', async () => {
    const samplePhotoB64 = uint8ArrayToBase64(new Uint8Array([0xff, 0xd8, 1, 2, 3]));
    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([
      {
        id: 'mem-enc-1',
        owner_id: 'device-1',
        date: '2026-12-10',
        title: 'Encrypted Trip',
        mood: 'grateful',
        place_name: 'Coastline',
        is_highlight: true,
        sync_status: 'synced',
        created_at: '2026-12-10T10:00:00.000Z',
        updated_at: '2026-12-10T10:00:00.000Z',
      },
    ]);
    jest.spyOn(localMemoryRepository, 'getAllItems').mockResolvedValue([
      {
        id: 'item-enc-1',
        memory_id: 'mem-enc-1',
        item_type: 'photo',
        text_content: 'Cliff view',
        media_path: 'file:///old/tapaday_media/photos/item-enc-1.jpg',
        latitude: null,
        longitude: null,
        place_name: null,
        media_source: 'app_folder',
        order_index: 0,
        sync_status: 'synced',
        created_at: '2026-12-10T10:00:00.000Z',
        updated_at: '2026-12-10T10:00:00.000Z',
      },
    ]);
    jest.spyOn(photoUploadRepository, 'getAllUploads').mockResolvedValue([]);
    jest.spyOn(taskRepository, 'getAllTasks').mockResolvedValue([]);
    jest.spyOn(taskRepository, 'getAllHabits').mockResolvedValue([]);
    jest.spyOn(organizationRepository, 'listTags').mockResolvedValue([]);
    jest.spyOn(organizationRepository, 'getAllTaggedMemories').mockResolvedValue([]);
    jest.spyOn(organizationRepository, 'listCollections').mockResolvedValue([]);
    jest.spyOn(organizationRepository, 'getAllCollectionMemberships').mockResolvedValue([]);

    jest.spyOn(FileSystem, 'getInfoAsync').mockResolvedValue({
      exists: true,
      isDirectory: false,
      uri: 'file:///mock',
      size: 5,
      modificationTime: 0,
    });
    jest.spyOn(FileSystem, 'readAsStringAsync').mockResolvedValue(samplePhotoB64);
    jest.spyOn(FileSystem, 'writeAsStringAsync').mockResolvedValue();
    jest.spyOn(FileSystem, 'makeDirectoryAsync').mockResolvedValue();

    const { zipBytes } = await buildZipBackupBytes();
    const encryptedEnvelope = await encryptBackupEnvelope(zipBytes, 'paper-and-ink-99', {
      iterations: 150,
    });

    const targetDb = new InMemoryDatabase();
    await runLocalMigrations(targetDb);
    const deps = {
      memoryRepo: new LocalMemoryRepository(targetDb),
      tasksRepo: new TaskRepository(targetDb),
      orgRepo: new OrganizationRepository(targetDb),
    };

    // Missing passphrase fails cleanly
    const missingPassRes = await restoreFullZipBytes(encryptedEnvelope, { dependencies: deps });
    expect(missingPassRes.success).toBe(false);
    expect(missingPassRes.wasEncrypted).toBe(true);
    expect(missingPassRes.error).toContain('passphrase');

    // Correct passphrase decrypts, verifies SHA-256 manifest, relinks photo, and restores SQLite
    const restoreRes = await restoreFullZipBytes(encryptedEnvelope, {
      passphrase: 'paper-and-ink-99',
      dependencies: deps,
    });
    expect(restoreRes.success).toBe(true);
    expect(restoreRes.wasEncrypted).toBe(true);
    expect(restoreRes.verifiedIntegrity).toBe(true);
    expect(restoreRes.importedMemories).toBe(1);
    expect(restoreRes.restoredMediaFiles).toBe(1);
  });

  it('GoogleDriveAppDataProvider enforces encrypted-only upload and uses appDataFolder scope', async () => {
    const fetchMock = jest.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('uploadType=multipart')) {
        expect(String(init?.body)).toContain('"parents":["appDataFolder"]');
        return {
          ok: true,
          status: 200,
          json: async () => ({ id: 'drive-id-1', name: 'backup.zip.enc', createdTime: '2026-12-22T00:00:00Z' }),
        } as unknown as Response;
      }
      if (url.includes('spaces=appDataFolder')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            files: [{ id: 'drive-id-1', name: 'backup.zip.enc', modifiedTime: '2026-12-22T00:00:00Z', size: '128' }],
          }),
        } as unknown as Response;
      }
      return { ok: true, status: 200 } as unknown as Response;
    });

    const provider = new GoogleDriveAppDataProvider({
      tokenSource: {
        isConfigured: () => true,
        getAccessToken: async () => 'oauth-token-123',
        getAccountEmail: async () => 'keeper@example.com',
      },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    const auth = await provider.getAuthStatus();
    expect(auth.isConfigured).toBe(true);
    expect(auth.isSignedIn).toBe(true);
    expect(auth.scopeDescription).toContain(GOOGLE_DRIVE_APPDATA_SCOPE);

    // Refuses plaintext ZIP upload
    const plaintextZip = new Uint8Array([80, 75, 3, 4, 1, 2, 3, 4]);
    const rejected = await provider.uploadEncryptedBackup(plaintextZip, {
      filename: 'plain.zip',
      createdAt: '2026-12-22T00:00:00Z',
      encrypted: true,
      sha256: 'abc',
    });
    expect(rejected.ok).toBe(false);
    expect(rejected.error).toContain('unencrypted');

    // Accepts encrypted TADENC01 envelope
    const encryptedBytes = await encryptBackupEnvelope(plaintextZip, 'byoc-secret', {
      iterations: 100,
    });
    const uploaded = await provider.uploadEncryptedBackup(encryptedBytes, {
      filename: 'backup.zip.enc',
      createdAt: '2026-12-22T00:00:00Z',
      encrypted: true,
      sha256: 'deadbeef',
    });
    expect(uploaded.ok).toBe(true);
    expect(uploaded.file?.id).toBe('drive-id-1');

    const listed = await provider.listBackups();
    expect(listed).toHaveLength(1);
    expect(listed[0].id).toBe('drive-id-1');
  });
});
