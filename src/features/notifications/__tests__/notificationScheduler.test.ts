import {
  scheduleGentleDailyReminder,
  cancelGentleDailyReminder,
  getScheduledReminderCount,
  getGentleDailyPromptForNotification,
} from '../notificationScheduler';
import { notifications } from '@/src/platform';
import { useNotificationStore } from '../notificationStore';
import * as repo from '../notificationRepository';
import { PROMPTS } from '@/src/config/prompts';

describe('Daily Gentle Notification Scheduler (T11.1)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    // Start each test with a clean slate
    await cancelGentleDailyReminder();
  });

  describe('Prompt selection and phrasing', () => {
    it('selects gentle prompts from the prompt bank without guilt or shaming words', () => {
      const guiltKeywords = ['failed', 'broke', 'missed', 'lazy', 'guilt', 'lost streak', 'hurry'];

      for (const prompt of PROMPTS) {
        const lower = prompt.text.toLowerCase();
        for (const badWord of guiltKeywords) {
          expect(lower).not.toContain(badWord);
        }
      }
    });

    it('returns a gentle prompt filtered by user interests', () => {
      const tripPrompt = getGentleDailyPromptForNotification(['trips'], new Date('2026-11-22'));
      expect(tripPrompt).toBeTruthy();
      expect(typeof tripPrompt).toBe('string');
      expect(tripPrompt.length).toBeGreaterThan(10);
    });
  });

  describe('Scheduling at user time and toggle', () => {
    it('schedules notification at specified user time', async () => {
      const scheduleSpy = jest.spyOn(notifications, 'scheduleDailyNotificationAsync');

      const result = await scheduleGentleDailyReminder({
        hour: 20,
        minute: 30,
        promptText: 'What made you smile today?',
      });

      expect(result.success).toBe(true);
      expect(result.notificationId).toBeDefined();
      expect(scheduleSpy).toHaveBeenCalledWith(
        20,
        30,
        'Tap a Day',
        'What made you smile today?',
      );
    });

    it('rejects invalid hour and minute values', async () => {
      const invalidHour = await scheduleGentleDailyReminder({ hour: 25, minute: 0 });
      expect(invalidHour.success).toBe(false);
      expect(invalidHour.error).toContain('Invalid reminder time');

      const invalidMinute = await scheduleGentleDailyReminder({ hour: 12, minute: 65 });
      expect(invalidMinute.success).toBe(false);
      expect(invalidMinute.error).toContain('Invalid reminder time');
    });

    it('handles permission denial gracefully', async () => {
      jest.spyOn(notifications, 'requestPermissionsAsync').mockResolvedValueOnce(false);

      const result = await scheduleGentleDailyReminder({ hour: 9, minute: 0 });
      expect(result.success).toBe(false);
      expect(result.error).toBe('Notification permission not granted');
    });

    it('cancels scheduled notifications when toggle is turned off', async () => {
      const cancelSpy = jest.spyOn(notifications, 'cancelAllScheduledNotificationsAsync');

      await scheduleGentleDailyReminder({ hour: 9, minute: 0 });
      await cancelGentleDailyReminder();

      expect(cancelSpy).toHaveBeenCalled();
      const count = await getScheduledReminderCount();
      expect(count).toBe(0);
    });
  });

  describe('Invariant: never more than one scheduled notification per day (T11.1 AC)', () => {
    it('guarantees strictly at most 1 notification scheduled when scheduled once', async () => {
      await scheduleGentleDailyReminder({ hour: 9, minute: 0 });
      const count = await getScheduledReminderCount();
      expect(count).toBe(1);
    });

    it('guarantees strictly at most 1 notification scheduled after multiple reschedule calls', async () => {
      // User changes reminder time repeatedly
      await scheduleGentleDailyReminder({ hour: 9, minute: 0 });
      expect(await getScheduledReminderCount()).toBe(1);

      await scheduleGentleDailyReminder({ hour: 14, minute: 0 });
      expect(await getScheduledReminderCount()).toBe(1);

      await scheduleGentleDailyReminder({ hour: 20, minute: 0 });
      expect(await getScheduledReminderCount()).toBe(1);

      await scheduleGentleDailyReminder({ hour: 22, minute: 30 });
      const finalCount = await getScheduledReminderCount();
      expect(finalCount).toBe(1);
    });

    it('cancels all and leaves 0 scheduled when user disables reminder', async () => {
      await scheduleGentleDailyReminder({ hour: 20, minute: 0 });
      expect(await getScheduledReminderCount()).toBe(1);

      await cancelGentleDailyReminder();
      expect(await getScheduledReminderCount()).toBe(0);
    });
  });

  describe('useNotificationStore integration', () => {
    it('enforces single scheduled notification through notification store saveReminderPreference', async () => {
      jest.spyOn(repo, 'updatePreferredTime').mockResolvedValue({ success: true, error: null });

      // Call 1
      await useNotificationStore.getState().saveReminderPreference('user-1', 9, 0, true);
      expect(await getScheduledReminderCount()).toBe(1);

      // Call 2
      await useNotificationStore.getState().saveReminderPreference('user-1', 20, 0, true);
      expect(await getScheduledReminderCount()).toBe(1);

      // Toggle off
      await useNotificationStore.getState().saveReminderPreference('user-1', 20, 0, false);
      expect(await getScheduledReminderCount()).toBe(0);
    });
  });
});
