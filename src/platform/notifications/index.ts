export interface INotifications {
  requestPermissionsAsync(): Promise<boolean>;
  scheduleDailyNotificationAsync(
    hour: number,
    minute: number,
    title: string,
    body: string,
  ): Promise<string>;
  cancelAllScheduledNotificationsAsync(): Promise<void>;
}

class DefaultNotifications implements INotifications {
  async requestPermissionsAsync(): Promise<boolean> {
    return true;
  }

  async scheduleDailyNotificationAsync(
    hour: number,
    minute: number,
    title: string,
    body: string,
  ): Promise<string> {
    return 'mock-notification-id';
  }

  async cancelAllScheduledNotificationsAsync(): Promise<void> {
    // Stub
  }
}

export const notifications: INotifications = new DefaultNotifications();
