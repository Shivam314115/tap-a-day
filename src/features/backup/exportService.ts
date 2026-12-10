import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { supabase } from '@/src/lib/supabase';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { photoUploadRepository } from '@/src/features/photos/photoUploadRepository';
import { isCloudSyncEnabled } from '@/src/features/sync/cloudSyncConfig';
import { useAuthStore } from '@/src/features/auth';
import { taskRepository } from '@/src/features/tasks/taskRepository';
import { organizationRepository } from '@/src/features/organization/organizationRepository';

export interface ExportOptions {
  startDate?: string;
  endDate?: string;
  format?: 'json' | 'zip';
}

export interface ExportResult {
  success: boolean;
  memoryCount: number;
  exportedAt: string;
  tempFileDeleted: boolean;
  error?: string;
}

/**
 * Exports all local memories, items (text, photos, videos, voice, places), and metadata as JSON.
 */
export async function exportUserData(
  options: ExportOptions = {},
): Promise<ExportResult> {
  let tempFilePath: string | null = null;
  let tempFileDeleted = false;

  try {
    const user = useAuthStore.getState().user;
    let exportData: any = null;

    // 1. Optional remote export only when Cloud Sync Tier is enabled
    if (isCloudSyncEnabled()) {
      try {
        const { data, error } = await supabase.functions.invoke(
          'export-user-data',
          {
            body: options,
          },
        );
        if (!error && data && data.data) {
          exportData = data.data;
        }
      } catch {
        // Fallback to local storage export below
      }
    }

    // 2. Local-first export: compile complete local SQLite journal archive
    if (!exportData) {
      let memories = await localMemoryRepository.getAllMemories();

      if (options.startDate) {
        memories = memories.filter((m) => m.date >= options.startDate!);
      }
      if (options.endDate) {
        memories = memories.filter((m) => m.date <= options.endDate!);
      }

      const [allItems, uploads, tasks, habits, tags, taggedMemories, collections, collectionMemberships] = await Promise.all([
        localMemoryRepository.getAllItems(),
        photoUploadRepository.getAllUploads(),
        taskRepository.getAllTasks(),
        taskRepository.getAllHabits(),
        organizationRepository.listTags(),
        organizationRepository.getAllTaggedMemories(),
        organizationRepository.listCollections(),
        organizationRepository.getAllCollectionMemberships(),
      ]);

      const memoryIds = new Set(memories.map((m) => m.id));
      const items = allItems.filter((item) => memoryIds.has(item.memory_id));
      const dates = new Set(memories.map((memory) => memory.date));

      exportData = {
        manifest: {
          appName: 'Tap a Day',
          version: '1.0.0',
          storageMode: 'local-first',
          exportedAt: new Date().toISOString(),
          userId: user?.id || 'local_user',
          memoryCount: memories.length,
          itemCount: items.length,
          mediaCount: uploads.length,
          range: {
            startDate: options.startDate || 'all',
            endDate: options.endDate || 'all',
          },
        },
        memories,
        items,
        media: uploads.map((u) => ({
          id: u.id,
          itemId: u.item_id,
          memoryId: u.memory_id,
          localUri: u.local_uri,
          sizeBytes: u.size_bytes,
          status: u.status,
          createdAt: u.created_at,
        })),
        tasks: tasks.filter((task) => dates.has(task.memory_date)),
        habits,
        tags,
        taggedMemories: taggedMemories.filter((entry) => memoryIds.has(entry.memoryId)),
        collections,
        collectionMemberships: collectionMemberships.filter((entry) => memoryIds.has(entry.memoryId)),
      };
    }

    const memoryCount = exportData?.manifest?.memoryCount ?? 0;
    const exportedAt = exportData?.manifest?.exportedAt ?? new Date().toISOString();

    // 3. Serialize to temporary file in cache directory
    const fileName = `tap-a-day-export-${Date.now()}.json`;
    tempFilePath = `${FileSystem.cacheDirectory || ''}${fileName}`;

    await FileSystem.writeAsStringAsync(
      tempFilePath,
      JSON.stringify(exportData, null, 2),
      {
        encoding: FileSystem.EncodingType.UTF8,
      },
    );

    // 4. Share via OS Share Sheet
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(tempFilePath, {
        mimeType: 'application/json',
        dialogTitle: 'Export Tap a Day Archive',
        UTI: 'public.json',
      });
    }

    // 5. AC Invariant: Clean up temporary file after export delivery
    if (tempFilePath) {
      try {
        await FileSystem.deleteAsync(tempFilePath, { idempotent: true });
        tempFileDeleted = true;
      } catch {
        // Ignored if file was already removed
      }
    }

    return {
      success: true,
      memoryCount,
      exportedAt,
      tempFileDeleted,
    };
  } catch (error: any) {
    // Ensure temp file deletion even on error
    if (tempFilePath) {
      try {
        await FileSystem.deleteAsync(tempFilePath, { idempotent: true });
        tempFileDeleted = true;
      } catch {
        // Ignored
      }
    }

    return {
      success: false,
      memoryCount: 0,
      exportedAt: new Date().toISOString(),
      tempFileDeleted,
      error: error?.message || 'Failed to export user data',
    };
  }
}
