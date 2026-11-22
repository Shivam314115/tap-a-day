import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

export interface INotifications {
  requestPermissionsAsync(): Promise<boolean>;
  scheduleDailyNotificationAsync(
    hour: number,
    minute: number,
    title: string,
    body: string,
  ): Promise<string>;
  cancelAllScheduledNotificationsAsync(): Promise<void>;
  getAllScheduledNotificationsAsync(): Promise<Notifications.NotificationRequest[]>;
}

class NativeNotifications implements INotifications {
  async requestPermissionsAsync(): Promise<boolean> {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
      return true;
    }
    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      return finalStatus === 'granted';
    } catch {
      return false;
    }
  }

  async scheduleDailyNotificationAsync(
    hour: number,
    minute: number,
    title: string,
    body: string,
  ): Promise<string> {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
      return 'web-notification-id';
    }
    try {
      await this.cancelAllScheduledNotificationsAsync();
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
        },
      });
      return id;
    } catch {
      return 'fallback-notification-id';
    }
  }

  async cancelAllScheduledNotificationsAsync(): Promise<void> {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
      return;
    }
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch {
      // Ignored
    }
  }

  async getAllScheduledNotificationsAsync(): Promise<Notifications.NotificationRequest[]> {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
      return [];
    }
    try {
      return await Notifications.getAllScheduledNotificationsAsync();
    } catch {
      return [];
    }
  }
}

export const notifications: INotifications = new NativeNotifications();
