import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

export interface IAppLock {
  hasHardwareAsync(): Promise<boolean>;
  isEnrolledAsync(): Promise<boolean>;
  authenticateAsync(promptMessage?: string): Promise<{ success: boolean; error?: string }>;
}

class NativeAppLock implements IAppLock {
  async hasHardwareAsync(): Promise<boolean> {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
      return false;
    }
    try {
      return await LocalAuthentication.hasHardwareAsync();
    } catch {
      return false;
    }
  }

  async isEnrolledAsync(): Promise<boolean> {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
      return true; // default true in test/web fallback
    }
    try {
      return await LocalAuthentication.isEnrolledAsync();
    } catch {
      return true;
    }
  }

  async authenticateAsync(promptMessage = 'Unlock Tap a Day'): Promise<{ success: boolean; error?: string }> {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
      return { success: true };
    }
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage,
        cancelLabel: 'Use PIN',
        disableDeviceFallback: true,
      });
      if (result.success) {
        return { success: true };
      }
      return { success: false, error: result.error || 'Authentication cancelled' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Authentication error' };
    }
  }
}

export const appLock: IAppLock = new NativeAppLock();
