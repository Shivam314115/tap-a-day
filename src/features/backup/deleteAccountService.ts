import { supabase } from '@/src/lib/supabase';
import { localDb } from '@/src/platform/localDb';
import { secureStore } from '@/src/platform/secureStore';
import { localMediaManager } from '@/src/features/media/localMediaManager';
import { localAiManager } from '@/src/platform/localAi';
import { useAuthStore } from '@/src/features/auth';

export interface DeleteAccountResult {
  success: boolean;
  error?: string;
}

/**
 * Permanently wipes local SQLite tables, app-folder media (`tapaday_media/`),
 * App Lock SecureStore keys, and optionally cloud user data if authenticated.
 * External gallery files referenced via `external_gallery` are never deleted.
 */
export async function deleteAccount(
  confirmationPhrase: string,
): Promise<DeleteAccountResult> {
  if (confirmationPhrase.trim().toUpperCase() !== 'DELETE') {
    return {
      success: false,
      error: 'Confirmation phrase must be exactly "DELETE"',
    };
  }

  try {
    // 1. Invoke Supabase Edge Function only if user has an active session
    const currentUser = useAuthStore.getState().user;
    if (currentUser) {
      try {
        const { data, error } = await supabase.functions.invoke('delete-account', {
          body: { confirmation: 'DELETE' },
        });

        if (error) {
          console.warn('Remote delete-account notice:', error.message);
        } else if (data?.error) {
          console.warn('Remote delete-account notice:', data.error);
        }
      } catch (err: any) {
        console.warn('Remote delete-account invocation failed:', err.message);
      }
    }

    // 2. Wipe local SQLite database tables cleanly
    try {
      await localDb.execAsync(`
        DELETE FROM sync_queue;
        DELETE FROM local_media_uploads;
        DELETE FROM local_ai_summaries;
        DELETE FROM local_tasks;
        DELETE FROM local_habits;
        DELETE FROM local_memory_items;
        DELETE FROM local_memories;
        DELETE FROM local_drafts;
      `);
    } catch (err: any) {
      console.warn('Local database cleanup warning:', err.message);
    }

    // 3. Wipe app-owned media & offline AI models folders without touching gallery
    await localMediaManager.wipeAppMediaFolder();
    await localAiManager.wipeModelsFolder();

    // 4. Clear actual App Lock SecureStore keys
    try {
      await secureStore.deleteItem('tap_a_day_pin_hash');
      await secureStore.deleteItem('tap_a_day_pin_salt');
      await secureStore.deleteItem('tap_a_day_biometric_enabled');
      await secureStore.deleteItem('tap_a_day_lock_configured');
      await secureStore.deleteItem('app_lock_pin_hash');
      await secureStore.deleteItem('app_lock_pin_salt');
      await secureStore.deleteItem('app_lock_enabled');
    } catch {
      // Ignored
    }

    // 5. Sign out auth session if present
    try {
      await useAuthStore.getState().signOut();
    } catch {
      // Ignored
    }

    return { success: true };
  } catch (error: any) {
    return {
      success: false,
      error: error?.message || 'Failed to complete data deletion',
    };
  }
}
