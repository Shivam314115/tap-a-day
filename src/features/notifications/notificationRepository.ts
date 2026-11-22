import { supabase } from '@/src/lib/supabase';

export interface NotificationPrefs {
  user_id: string;
  daily_prompt: boolean;
  on_this_day: boolean;
  weekly_recap: boolean;
  circle_prompt: boolean;
  capsule: boolean;
  shared_activity: boolean;
  preferred_time: string;
  created_at: string;
  updated_at: string;
}

export async function getNotificationPrefs(userId: string): Promise<{
  data: NotificationPrefs | null;
  error: Error | null;
}> {
  try {
    const { data, error } = await supabase
      .from('notification_prefs')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return { data: null, error: new Error(error.message) };
    }
    return { data, error: null };
  } catch (err: any) {
    return { data: null, error: err };
  }
}

export async function updatePreferredTime(
  userId: string,
  preferredTime: string,
  dailyPrompt = true,
): Promise<{ success: boolean; error: Error | null }> {
  try {
    const { error } = await supabase
      .from('notification_prefs')
      .upsert({
        user_id: userId,
        preferred_time: preferredTime,
        daily_prompt: dailyPrompt,
        updated_at: new Date().toISOString(),
      });

    if (error) {
      return { success: false, error: new Error(error.message) };
    }
    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err };
  }
}
