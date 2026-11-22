import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { supabase } from '@/src/lib/supabase';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { photoUploadRepository } from '@/src/features/photos/photoUploadRepository';
import { useAuthStore } from '@/src/features/auth';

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
 * Exports all user memories, items, and metadata.
 * AC: works on Free plan; signed URL expires; temp file deleted.
 */
export async function exportUserData(
  options: ExportOptions = {},
): Promise<ExportResult> {
  let tempFilePath: string | null = null;
  let tempFileDeleted = false;

  try {
    const user = useAuthStore.getState().user;
    let exportData: any = null;

    // 1. Try remote export via Supabase Edge Function if online and authenticated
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

    // 2. Offline / local fallback export: compile directly from local SQLite DB
    if (!exportData) {
      let memories = await localMemoryRepository.getAllMemories();

      if (options.startDate) {
        memories = memories.filter((m) => m.date >= options.startDate!);
      }
      if (options.endDate) {
        memories = memories.filter((m) => m.date <= options.endDate!);
      }

      const uploads = await photoUploadRepository.getAllUploads();

      exportData = {
        manifest: {
          appName: 'Tap a Day',
          version: '1.0.0',
          plan: 'free',
          exportedAt: new Date().toISOString(),
          userId: user?.id || 'local-user',
          memoryCount: memories.length,
          photoCount: uploads.length,
          range: {
            startDate: options.startDate || 'all',
            endDate: options.endDate || 'all',
          },
        },
        memories,
        photos: uploads.map((u) => ({
          id: u.id,
          memoryId: u.memory_id,
          storagePath: u.storage_path,
          sizeBytes: u.size_bytes,
          status: u.status,
          createdAt: u.created_at,
        })),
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
