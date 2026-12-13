import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { notifications } from '@/src/platform';
import { updatePreferredTime, getNotificationPrefs } from './notificationRepository';
import { getDailyPrompt } from '@/src/config/prompts';

const LOCAL_NOTIFICATION_PREFS_KEY = 'tap_a_day_local_notification_prefs';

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
    interests?: string[],
    customPrompt?: string,
  ) => Promise<boolean>;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  preferredTime: '20:00:00',
  dailyPromptEnabled: true,
  isLoading: false,
  error: null,

  loadPreferences: async (userId: string) => {
    set({ isLoading: true, error: null });
    if (!userId || userId === 'local-user') {
      try {
        const raw = await AsyncStorage.getItem(LOCAL_NOTIFICATION_PREFS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            preferredTime?: string;
            dailyPromptEnabled?: boolean;
          };
          set({
            preferredTime: parsed.preferredTime || '20:00:00',
            dailyPromptEnabled:
              typeof parsed.dailyPromptEnabled === 'boolean'
                ? parsed.dailyPromptEnabled
                : true,
            isLoading: false,
          });
          return;
        }
      } catch {
        // Fall through to defaults
      }
      set({ isLoading: false });
      return;
    }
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
    interests?: string[],
    customPrompt?: string,
  ) => {
    const formattedTime = `${hour.toString().padStart(2, '0')}:${minute
      .toString()
      .padStart(2, '0')}:00`;

    // 1. Optimistic immediate state update so UI switches & chips respond with zero latency
    set({
      preferredTime: formattedTime,
      dailyPromptEnabled: enabled,
      error: null,
    });

    try {
      // 2. Schedule or cancel local daily notification
      if (enabled) {
        const granted = await notifications.requestPermissionsAsync();
        if (granted) {
          const prompt =
            customPrompt || getDailyPrompt(interests || [], new Date()).text;
          await notifications.scheduleDailyNotificationAsync(
            hour,
            minute,
            'Tap a Day',
            prompt,
          );
        }
      } else {
        await notifications.cancelAllScheduledNotificationsAsync();
      }

      // 3. Persist locally and optionally to remote backend when enabled
      await AsyncStorage.setItem(
        LOCAL_NOTIFICATION_PREFS_KEY,
        JSON.stringify({ preferredTime: formattedTime, dailyPromptEnabled: enabled }),
      ).catch(() => {});

      if (userId && userId !== 'local-user') {
        void updatePreferredTime(userId, formattedTime, enabled);
      }

      return true;
    } catch (err: unknown) {
      set({
        error: err instanceof Error ? err.message : 'Failed to update reminder',
      });
      return false;
    }
  },
}));
