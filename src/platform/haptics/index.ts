/**
 * Lightweight Tactile Haptics Abstraction
 * Uses React Native's built-in Vibration API with ultra-short pulses on physical
 * Android/iOS devices so interactions feel subtly tactile without introducing
 * extra native dependencies. No-ops cleanly in Jest and on web.
 */

import { Platform, Vibration } from 'react-native';

export interface IHapticsService {
  light(): void;
  selection(): void;
  success(): void;
}

function canVibrate(): boolean {
  if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') {
    return false;
  }
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

function pulse(durationMs: number): void {
  if (!canVibrate()) return;
  try {
    Vibration.vibrate(durationMs);
  } catch {
    // Gracefully ignore when permission or hardware vibrator is unavailable.
  }
}

export const haptics: IHapticsService = {
  light: () => pulse(8),
  selection: () => pulse(10),
  success: () => pulse(14),
};
