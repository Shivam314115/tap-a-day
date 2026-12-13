/**
 * Hardware & Runtime Capability Profiler
 * Determines RAM tier, native bridge presence, and safe token/model limits
 * without crashing Expo Go or Web (no static requires of optional native modules).
 */

import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';

let Device: { totalMemory?: number } | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Device = require('expo-device');
} catch {
  Device = null;
}

export type DeviceMemoryTier = 'low_end' | 'mid_tier' | 'high_tier';

export interface DeviceAiCapabilities {
  platform: typeof Platform.OS;
  ramMb: number | null;
  tier: DeviceMemoryTier;
  hasNativeOcr: boolean;
  hasNativeSlm: boolean;
  maxContextChars: number;
  maxOcrWidth: number;
  recommendedSlmId: string | null;
}

let testCapabilitiesOverride: Partial<DeviceAiCapabilities> | null = null;

export function setDeviceCapabilitiesForTesting(
  override: Partial<DeviceAiCapabilities> | null,
): void {
  testCapabilitiesOverride = override;
}

export function classifyMemoryTier(ramMb: number | null): DeviceMemoryTier {
  if (ramMb === null || ramMb <= 0) return 'low_end';
  if (ramMb < 4200) return 'low_end'; // <= 4 GB phones (2-4 GB physical RAM)
  if (ramMb < 6000) return 'mid_tier'; // ~4.5-6 GB phones
  return 'high_tier'; // >= 6 GB phones
}

function readSystemRamMb(): number | null {
  try {
    if (typeof Device?.totalMemory === 'number' && Device.totalMemory > 0) {
      return Math.round(Device.totalMemory / (1024 * 1024));
    }

    const expoDevice = (NativeModules as Record<string, any>)?.ExpoDevice;
    if (expoDevice && typeof expoDevice.totalMemory === 'number' && expoDevice.totalMemory > 0) {
      return Math.round(expoDevice.totalMemory / (1024 * 1024));
    }

    const constants = Platform.constants as Record<string, any> | undefined;
    if (constants && typeof constants.totalMemory === 'number' && constants.totalMemory > 0) {
      return Math.round(constants.totalMemory / (1024 * 1024));
    }

    if (typeof navigator !== 'undefined' && typeof (navigator as any).deviceMemory === 'number') {
      return Math.round((navigator as any).deviceMemory * 1024);
    }
  } catch {
    // Graceful unknown fallback -> treated conservatively as low_end
  }
  return null;
}

export function detectNativeOcrAvailable(): boolean {
  const mods = NativeModules as Record<string, any>;
  return Boolean(mods?.TextRecognition?.recognize || mods?.MlkitOcr?.detectFromUri);
}

export function detectNativeSlmAvailable(): boolean {
  const mods = NativeModules as Record<string, any>;
  return Boolean(TurboModuleRegistry.get('RNLlama') || mods?.RNLlama || mods?.ExecuTorch);
}

export function getDeviceAiCapabilities(): DeviceAiCapabilities {
  const ramMb =
    testCapabilitiesOverride &&
    Object.prototype.hasOwnProperty.call(testCapabilitiesOverride, 'ramMb')
      ? (testCapabilitiesOverride.ramMb ?? null)
      : readSystemRamMb();
  const tier =
    testCapabilitiesOverride?.tier ??
    (Platform.OS === 'web' ? 'low_end' : classifyMemoryTier(ramMb));

  const hasNativeOcr =
    testCapabilitiesOverride?.hasNativeOcr ?? detectNativeOcrAvailable();
  const hasNativeSlm =
    testCapabilitiesOverride?.hasNativeSlm ?? detectNativeSlmAvailable();

  const maxContextChars =
    tier === 'high_tier' ? 3200 : tier === 'mid_tier' ? 1800 : 1200;

  const recommendedSlmId =
    tier === 'high_tier'
      ? 'llama-3.2-1b-q4'
      : tier === 'mid_tier'
        ? 'qwen2.5-0.5b-q4'
        : null;

  return {
    platform: Platform.OS,
    ramMb,
    tier,
    hasNativeOcr,
    hasNativeSlm,
    maxContextChars,
    maxOcrWidth: 1280,
    recommendedSlmId,
    ...testCapabilitiesOverride,
  };
}
