import {
  getBackupStatus,
  triggerManualSync,
  formatBytes,
} from '../backupService';
import { exportUserData } from '../exportService';
import { deleteAccount } from '../deleteAccountService';
import { photoUploadRepository } from '@/src/features/photos/photoUploadRepository';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { supabase } from '@/src/lib/supabase';
import { localDb } from '@/src/platform/localDb';
import { secureStore } from '@/src/platform/secureStore';
import { useAuthStore } from '@/src/features/auth';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

describe('Backup, Export, and Delete Account Services (M12)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getBackupStatus and formatBytes (T12.2 AC: numbers match DB)', () => {
    it('returns exact numbers matching database repositories', async () => {
      jest
        .spyOn(photoUploadRepository, 'getTotalStorageUsed')
        .mockResolvedValue(10485760); // 10 MB
      jest.spyOn(photoUploadRepository, 'getAllUploads').mockResolvedValue([
        {
          id: 'u-1',
          item_id: 'i-1',
          memory_id: 'm-1',
          local_uri: 'file:///p1.jpg',
          storage_path: 'user/p1.jpg',
          status: 'synced',
          size_bytes: 5242880,
          error: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: 'u-2',
          item_id: 'i-2',
          memory_id: 'm-2',
          local_uri: 'file:///p2.jpg',
          storage_path: 'user/p2.jpg',
          status: 'synced',
          size_bytes: 5242880,
          error: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]);
      jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([
        {
          id: 'm-1',
          owner_id: 'user-1',
          date: '2026-11-20',
          title: 'Memory 1',
          mood: 'calm',
          place_name: null,
          latitude: null,
          longitude: null,
          is_highlight: false,
          sync_status: 'synced',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]);
      jest.spyOn(syncQueueRepository, 'getQueueLength').mockResolvedValue(0);
      const now = new Date('2026-11-22T12:00:00Z');
      jest.spyOn(syncWorker, 'getLastSyncAt').mockReturnValue(now);
      jest.spyOn(syncWorker, 'getIsSyncing').mockReturnValue(false);

      const status = await getBackupStatus();

      // Invariant: numbers match DB
      expect(status.usedBytes).toBe(10485760);
      expect(status.limitBytes).toBe(1073741824); // 1 GB
      expect(status.photoCount).toBe(2);
      expect(status.memoryCount).toBe(1);
      expect(status.pendingSyncCount).toBe(0);
      expect(status.lastSyncAt).toEqual(now);
      expect(status.isSyncing).toBe(false);
      expect(status.percentUsed).toBeCloseTo(1.0, 1);
    });

    it('formats bytes into clean human-readable strings', () => {
      expect(formatBytes(0)).toBe('0 B');
      expect(formatBytes(1024)).toBe('1 KB');
      expect(formatBytes(1048576)).toBe('1 MB');
      expect(formatBytes(1073741824)).toBe('1 GB');
    });

    it('triggerManualSync refreshes local storage status when cloud sync is disabled', async () => {
      const syncSpy = jest.spyOn(syncWorker, 'triggerSync').mockResolvedValue();
      jest
        .spyOn(photoUploadRepository, 'getTotalStorageUsed')
        .mockResolvedValue(0);
      jest.spyOn(photoUploadRepository, 'getAllUploads').mockResolvedValue([]);
      jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([]);
      jest.spyOn(syncQueueRepository, 'getQueueLength').mockResolvedValue(0);

      const status = await triggerManualSync();

      expect(syncSpy).not.toHaveBeenCalled();
      expect(status.usedBytes).toBe(0);
      expect(status.cloudSyncEnabled).toBe(false);
    });
  });

  describe('exportUserData (T12.3 AC: works on Free plan, temp file deleted)', () => {
    it('creates export file, delivers via OS share, and cleans up temporary file', async () => {
      jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([
        {
          id: 'm-export-1',
          owner_id: 'user-1',
          date: '2026-11-21',
          title: 'Exported Memory',
          mood: 'grateful',
          place_name: null,
          latitude: null,
          longitude: null,
          is_highlight: false,
          sync_status: 'synced',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]);
      jest.spyOn(photoUploadRepository, 'getAllUploads').mockResolvedValue([]);

      const writeSpy = jest.spyOn(FileSystem, 'writeAsStringAsync');
      const shareSpy = jest.spyOn(Sharing, 'shareAsync');
      const deleteSpy = jest.spyOn(FileSystem, 'deleteAsync');

      const result = await exportUserData();

      expect(result.success).toBe(true);
      expect(result.memoryCount).toBe(1);
      expect(result.tempFileDeleted).toBe(true);

      // Verify write to cache directory
      expect(writeSpy).toHaveBeenCalledWith(
        expect.stringContaining('tap-a-day-export-'),
        expect.stringContaining('Exported Memory'),
        expect.any(Object),
      );

      // Verify shared via OS share sheet
      expect(shareSpy).toHaveBeenCalledWith(
        expect.stringContaining('tap-a-day-export-'),
        expect.objectContaining({ mimeType: 'application/json' }),
      );

      // Invariant: temp file deleted after export delivery
      expect(deleteSpy).toHaveBeenCalledWith(
        expect.stringContaining('tap-a-day-export-'),
        { idempotent: true },
      );
    });

    it('cleans up temporary file even if sharing throws an error', async () => {
      jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([]);
      jest.spyOn(photoUploadRepository, 'getAllUploads').mockResolvedValue([]);
      jest.spyOn(Sharing, 'shareAsync').mockRejectedValueOnce(new Error('User cancelled'));

      const deleteSpy = jest.spyOn(FileSystem, 'deleteAsync');

      const result = await exportUserData();

      expect(result.success).toBe(false);
      expect(result.tempFileDeleted).toBe(true);
      expect(deleteSpy).toHaveBeenCalled();
    });
  });

  describe('deleteAccount (T12.4 AC: rows and media removed)', () => {
    it('rejects confirmation phrases other than DELETE', async () => {
      const result = await deleteAccount('no');
      expect(result.success).toBe(false);
      expect(result.error).toContain('DELETE');
    });

    it('calls delete-account Edge function when signed in, wipes local DB & app folder, clears secure store, and signs out', async () => {
      useAuthStore.setState({ user: { id: 'user-1', email: 'test@example.com' } as any });
      const invokeSpy = jest
        .spyOn(supabase.functions.constructor.prototype as any, 'invoke')
        .mockResolvedValue({ data: { success: true }, error: null });
      const execSpy = jest.spyOn(localDb, 'execAsync').mockResolvedValue();
      const deleteKeySpy = jest.spyOn(secureStore, 'deleteItem').mockResolvedValue();
      const signOutSpy = jest
        .spyOn(useAuthStore.getState(), 'signOut')
        .mockResolvedValue();

      const result = await deleteAccount('DELETE');

      expect(result.success).toBe(true);

      // 1. Edge function invoked
      expect(invokeSpy).toHaveBeenCalledWith('delete-account', {
        body: { confirmation: 'DELETE' },
      });

      // 2. Local database wiped
      expect(execSpy).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM local_memories'),
      );
      expect(execSpy).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM local_memory_items'),
      );

      // 3. Secure store cleared
      expect(deleteKeySpy).toHaveBeenCalledWith('tap_a_day_pin_hash');
      expect(deleteKeySpy).toHaveBeenCalledWith('tap_a_day_pin_salt');

      // 4. Auth signed out
      expect(signOutSpy).toHaveBeenCalled();
    });
  });
});
