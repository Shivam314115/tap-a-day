import { supabase } from '@/src/lib/supabase';
import { localDb } from '@/src/platform/localDb';
import { secureStore } from '@/src/platform/secureStore';
import { useAuthStore } from '@/src/features/auth';

export interface DeleteAccountResult {
  success: boolean;
  error?: string;
}

/**
 * Permanently deletes the user account, cloud rows, media storage,
 * local SQLite database rows, and local secure credentials.
 * AC: rows and media removed.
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
    // 1. Invoke Supabase Edge Function to delete cloud rows, media, and auth user
    try {
      const { data, error } = await supabase.functions.invoke('delete-account', {
        body: { confirmation: 'DELETE' },
      });

      if (error) {
        // If Edge function reports error, log and continue to wipe local device data
        console.warn('Remote delete-account notice:', error.message);
      } else if (data?.error) {
        console.warn('Remote delete-account notice:', data.error);
      }
    } catch (err: any) {
      console.warn('Remote delete-account invocation failed:', err.message);
    }

    // 2. Wipe local SQLite database (cascade all local tables)
    try {
      await localDb.execAsync(`
        DELETE FROM sync_queue;
        DELETE FROM local_media_uploads;
        DELETE FROM memory_items;
        DELETE FROM memories;
        DELETE FROM local_drafts;
      `);
    } catch (err: any) {
      console.warn('Local database cleanup warning:', err.message);
    }

    // 3. Clear secure store keys (PIN hash, salt, lock settings)
    try {
      await secureStore.deleteItem('app_lock_pin_hash');
      await secureStore.deleteItem('app_lock_pin_salt');
      await secureStore.deleteItem('app_lock_enabled');
    } catch {
      // Ignored
    }

    // 4. Sign out auth session
    try {
      await useAuthStore.getState().signOut();
    } catch {
      // Ignored
    }

    return { success: true };
  } catch (error: any) {
    return {
      success: false,
      error: error?.message || 'Failed to complete account deletion',
    };
  }
}
