import { useNotificationStore } from '../notificationStore';
import * as repo from '../notificationRepository';
import { notifications } from '@/src/platform';

describe('Notification Store (T3.4)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('schedules notification and updates repo when enabled', async () => {
    const updateSpy = jest
      .spyOn(repo, 'updatePreferredTime')
      .mockResolvedValue({ success: true, error: null });

    const scheduleSpy = jest.spyOn(notifications, 'scheduleDailyNotificationAsync');
    const reqPermSpy = jest.spyOn(notifications, 'requestPermissionsAsync');

    const success = await useNotificationStore
      .getState()
      .saveReminderPreference('u-1', 20, 0, true);

    expect(success).toBe(true);
    expect(reqPermSpy).toHaveBeenCalled();
    expect(scheduleSpy).toHaveBeenCalledWith(20, 0, expect.any(String), expect.any(String));
    expect(updateSpy).toHaveBeenCalledWith('u-1', '20:00:00', true);
    expect(useNotificationStore.getState().preferredTime).toBe('20:00:00');
    expect(useNotificationStore.getState().dailyPromptEnabled).toBe(true);
  });

  it('cancels scheduled notifications when disabled', async () => {
    const updateSpy = jest
      .spyOn(repo, 'updatePreferredTime')
      .mockResolvedValue({ success: true, error: null });

    const cancelSpy = jest.spyOn(notifications, 'cancelAllScheduledNotificationsAsync');

    const success = await useNotificationStore
      .getState()
      .saveReminderPreference('u-1', 9, 30, false);

    expect(success).toBe(true);
    expect(cancelSpy).toHaveBeenCalled();
    expect(updateSpy).toHaveBeenCalledWith('u-1', '09:30:00', false);
    expect(useNotificationStore.getState().dailyPromptEnabled).toBe(false);
  });
});
