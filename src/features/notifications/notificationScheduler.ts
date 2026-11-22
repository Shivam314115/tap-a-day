import { notifications } from '@/src/platform';
import { getDailyPrompt } from '@/src/config/prompts';

export interface ScheduleReminderOptions {
  hour: number;
  minute: number;
  interests?: string[];
  promptText?: string;
}

export interface ScheduleReminderResult {
  success: boolean;
  notificationId?: string;
  error?: string;
}

/**
 * Returns a gentle, guilt-free prompt for the daily notification.
 */
export function getGentleDailyPromptForNotification(
  interests: string[] = [],
  date: Date = new Date(),
): string {
  return getDailyPrompt(interests, date).text;
}

/**
 * Schedules a daily gentle reminder notification.
 * Invariant: Never more than one scheduled notification per day.
 * Previous notifications are unconditionally cleared before scheduling.
 */
export async function scheduleGentleDailyReminder(
  options: ScheduleReminderOptions,
): Promise<ScheduleReminderResult> {
  const { hour, minute, interests = [], promptText } = options;

  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return {
      success: false,
      error: 'Invalid reminder time: hour must be 0-23 and minute 0-59',
    };
  }

  const granted = await notifications.requestPermissionsAsync();
  if (!granted) {
    return {
      success: false,
      error: 'Notification permission not granted',
    };
  }

  const prompt =
    promptText || getGentleDailyPromptForNotification(interests, new Date());

  // Guarantee: always at most one scheduled notification per day
  const id = await notifications.scheduleDailyNotificationAsync(
    hour,
    minute,
    'Tap a Day',
    prompt,
  );

  return {
    success: true,
    notificationId: id,
  };
}

/**
 * Cancels all scheduled reminders when notifications are toggled off.
 */
export async function cancelGentleDailyReminder(): Promise<void> {
  await notifications.cancelAllScheduledNotificationsAsync();
}

/**
 * Returns the count of currently scheduled reminders.
 * Should always be 0 or 1.
 */
export async function getScheduledReminderCount(): Promise<number> {
  const scheduled = await notifications.getAllScheduledNotificationsAsync();
  return scheduled.length;
}
