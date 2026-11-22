import { create } from 'zustand';
import { notifications } from '@/src/platform';
import { updatePreferredTime, getNotificationPrefs } from './notificationRepository';

export interface NotificationState {
  preferredTime: string;
  dailyPromptEnabled: boolean;
  isLoading: boolean;
  error: string | null;

  loadPreferences: (userId: string) => Promise<void>;
  saveReminderPreference: (
    userId: string,
    hour: number,
    minute: number,
    enabled: boolean,
  ) => Promise<boolean>;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  preferredTime: '20:00:00',
  dailyPromptEnabled: true,
  isLoading: false,
  error: null,

  loadPreferences: async (userId: string) => {
    set({ isLoading: true, error: null });
    const { data, error } = await getNotificationPrefs(userId);
    if (error) {
      set({ isLoading: false, error: error.message });
      return;
    }
    if (data) {
      set({
        preferredTime: data.preferred_time,
        dailyPromptEnabled: data.daily_prompt,
        isLoading: false,
      });
    } else {
      set({ isLoading: false });
    }
  },

  saveReminderPreference: async (
    userId: string,
    hour: number,
    minute: number,
    enabled: boolean,
  ) => {
    set({ isLoading: true, error: null });
    const formattedTime = `${hour.toString().padStart(2, '0')}:${minute
      .toString()
      .padStart(2, '0')}:00`;

    // 1. If enabled, request permission and schedule local daily notification
    if (enabled) {
      const granted = await notifications.requestPermissionsAsync();
      if (granted) {
        await notifications.scheduleDailyNotificationAsync(
          hour,
          minute,
          'Tap a Day',
          'Take a minute to capture today’s moment.',
        );
      }
    } else {
      await notifications.cancelAllScheduledNotificationsAsync();
    }

    // 2. Persist to Supabase notification_prefs
    const { success, error } = await updatePreferredTime(
      userId,
      formattedTime,
      enabled,
    );

    if (success) {
      set({
        preferredTime: formattedTime,
        dailyPromptEnabled: enabled,
        isLoading: false,
      });
      return true;
    } else {
      set({
        isLoading: false,
        error: error?.message || 'Failed to save reminder preference',
      });
      return false;
    }
  },
}));
