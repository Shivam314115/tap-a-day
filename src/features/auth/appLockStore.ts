import { create } from 'zustand';
import { secureStore, appLock, crypto } from '@/src/platform';
import { localDb, VaultNamespace } from '@/src/platform/localDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { isFeatureEnabled } from '@/src/config/features';

export const SECURE_KEY_PIN_HASH = 'tap_a_day_pin_hash';
export const SECURE_KEY_PIN_SALT = 'tap_a_day_pin_salt';
export const SECURE_KEY_DECOY_PIN_HASH = 'tap_a_day_decoy_pin_hash';
export const SECURE_KEY_DECOY_PIN_SALT = 'tap_a_day_decoy_pin_salt';
export const SECURE_KEY_BIOMETRIC_ENABLED = 'tap_a_day_biometric_enabled';
export const SECURE_KEY_LOCK_CONFIGURED = 'tap_a_day_lock_configured';

export const MAX_PIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30 * 1000; // 30 seconds

export interface AppLockState {
  isConfigured: boolean;
  isLocked: boolean;
  biometricEnabled: boolean;
  failedAttempts: number;
  lockoutUntil: number | null;
  isInitializing: boolean;
  hasDecoyPin: boolean;
  activeVault: VaultNamespace;

  // Actions
  initializeLock: () => Promise<void>;
  setupLock: (pin: string, enableBiometrics: boolean) => Promise<boolean>;
  setupDecoyPin: (decoyPin: string) => Promise<{ success: boolean; error?: string }>;
  removeDecoyPin: () => Promise<void>;
  unlockWithPin: (pin: string) => Promise<{
    success: boolean;
    vault?: VaultNamespace;
    error?: string;
    lockedOut?: boolean;
    remainingAttempts?: number;
  }>;
  unlockWithBiometrics: () => Promise<{ success: boolean; error?: string }>;
  lockApp: () => void;
  unlockApp: () => void;
  resetLock: () => Promise<void>;
  getLockoutSecondsRemaining: () => number;
}

export const useAppLockStore = create<AppLockState>((set, get) => ({
  isConfigured: false,
  isLocked: false,
  biometricEnabled: false,
  failedAttempts: 0,
  lockoutUntil: null,
  isInitializing: true,
  hasDecoyPin: false,
  activeVault: 'primary',

  initializeLock: async () => {
    try {
      const configured = await secureStore.getItem(SECURE_KEY_LOCK_CONFIGURED);
      const biometricStr = await secureStore.getItem(SECURE_KEY_BIOMETRIC_ENABLED);
      const decoyHash = await secureStore.getItem(SECURE_KEY_DECOY_PIN_HASH);

      if (configured === 'true') {
        set({
          isConfigured: true,
          // Mandatory cold-start lock if configured
          isLocked: true,
          biometricEnabled: biometricStr === 'true',
          hasDecoyPin: Boolean(decoyHash),
          activeVault: 'primary',
          isInitializing: false,
        });
      } else {
        set({
          isConfigured: false,
          isLocked: false,
          biometricEnabled: false,
          hasDecoyPin: Boolean(decoyHash),
          activeVault: 'primary',
          isInitializing: false,
        });
      }
    } catch {
      set({ isInitializing: false });
    }
  },

  setupDecoyPin: async (decoyPin: string) => {
    if (!isFeatureEnabled('hiddenVaultDecoy')) {
      return { success: false, error: 'Hidden vault decoy is disabled.' };
    }
    if (!decoyPin || decoyPin.length !== 4 || !/^\d{4}$/.test(decoyPin)) {
      return { success: false, error: 'Enter a 4-digit decoy PIN.' };
    }
    const primarySalt = await secureStore.getItem(SECURE_KEY_PIN_SALT);
    const primaryHash = await secureStore.getItem(SECURE_KEY_PIN_HASH);
    if (!primarySalt || !primaryHash) {
      return { success: false, error: 'Set your primary App Lock PIN first.' };
    }
    const matchesPrimary = (await crypto.hashPin(decoyPin, primarySalt)) === primaryHash;
    if (matchesPrimary) {
      return { success: false, error: 'Decoy PIN must be different from your primary PIN.' };
    }
    const decoySalt = await crypto.generateSalt(16);
    const decoyHash = await crypto.hashPin(decoyPin, decoySalt);
    await secureStore.setItem(SECURE_KEY_DECOY_PIN_SALT, decoySalt);
    await secureStore.setItem(SECURE_KEY_DECOY_PIN_HASH, decoyHash);
    set({ hasDecoyPin: true });
    return { success: true };
  },

  removeDecoyPin: async () => {
    await secureStore.deleteItem(SECURE_KEY_DECOY_PIN_SALT).catch(() => {});
    await secureStore.deleteItem(SECURE_KEY_DECOY_PIN_HASH).catch(() => {});
    if (localDb.setNamespace && get().activeVault !== 'primary') {
      await localDb.setNamespace('primary');
      await runLocalMigrations(localDb);
    }
    set({ hasDecoyPin: false, activeVault: 'primary' });
  },

  setupLock: async (pin: string, enableBiometrics: boolean) => {
    if (!pin || pin.length !== 4 || !/^\d{4}$/.test(pin)) {
      return false;
    }

    try {
      const salt = await crypto.generateSalt(16);
      const hash = await crypto.hashPin(pin, salt);

      await secureStore.setItem(SECURE_KEY_PIN_SALT, salt);
      await secureStore.setItem(SECURE_KEY_PIN_HASH, hash);
      await secureStore.setItem(
        SECURE_KEY_BIOMETRIC_ENABLED,
        enableBiometrics ? 'true' : 'false',
      );
      await secureStore.setItem(SECURE_KEY_LOCK_CONFIGURED, 'true');

      set({
        isConfigured: true,
        isLocked: false,
        biometricEnabled: enableBiometrics,
        failedAttempts: 0,
        lockoutUntil: null,
      });

      return true;
    } catch {
      return false;
    }
  },

  unlockWithPin: async (pin: string) => {
    const { lockoutUntil, failedAttempts } = get();
    const now = Date.now();

    // Check if currently locked out
    if (lockoutUntil && now < lockoutUntil) {
      const remainingSec = Math.ceil((lockoutUntil - now) / 1000);
      return {
        success: false,
        error: `Too many failed attempts. Try again in ${remainingSec}s.`,
        lockedOut: true,
        remainingAttempts: 0,
      };
    }

    try {
      const storedSalt = await secureStore.getItem(SECURE_KEY_PIN_SALT);
      const storedHash = await secureStore.getItem(SECURE_KEY_PIN_HASH);

      if (!storedSalt || !storedHash) {
        return {
          success: false,
          error: 'No PIN is configured on this device.',
        };
      }

      const inputHash = await crypto.hashPin(pin, storedSalt);

      if (inputHash === storedHash) {
        if (localDb.setNamespace && localDb.getNamespace?.() !== 'primary') {
          await localDb.setNamespace('primary');
          await runLocalMigrations(localDb);
        }
        set({
          isLocked: false,
          activeVault: 'primary',
          failedAttempts: 0,
          lockoutUntil: null,
        });
        return { success: true, vault: 'primary' as VaultNamespace };
      }

      if (isFeatureEnabled('hiddenVaultDecoy')) {
        const decoySalt = await secureStore.getItem(SECURE_KEY_DECOY_PIN_SALT);
        const decoyHash = await secureStore.getItem(SECURE_KEY_DECOY_PIN_HASH);
        if (decoySalt && decoyHash) {
          const decoyInputHash = await crypto.hashPin(pin, decoySalt);
          if (decoyInputHash === decoyHash) {
            if (localDb.setNamespace) {
              await localDb.setNamespace('decoy');
              await runLocalMigrations(localDb);
            }
            set({
              isLocked: false,
              activeVault: 'decoy',
              failedAttempts: 0,
              lockoutUntil: null,
            });
            return { success: true, vault: 'decoy' as VaultNamespace };
          }
        }
      }

      // Incorrect PIN
      const newAttempts = failedAttempts + 1;
      if (newAttempts >= MAX_PIN_ATTEMPTS) {
        const lockoutTime = Date.now() + LOCKOUT_DURATION_MS;
        set({
          failedAttempts: newAttempts,
          lockoutUntil: lockoutTime,
        });
        return {
          success: false,
          error: 'Too many incorrect attempts. Please wait 30 seconds.',
          lockedOut: true,
          remainingAttempts: 0,
        };
      } else {
        set({ failedAttempts: newAttempts });
        const remaining = MAX_PIN_ATTEMPTS - newAttempts;
        return {
          success: false,
          error: `Incorrect PIN. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
          lockedOut: false,
          remainingAttempts: remaining,
        };
      }
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Verification error',
      };
    }
  },

  unlockWithBiometrics: async () => {
    const { lockoutUntil, biometricEnabled } = get();
    const now = Date.now();

    if (lockoutUntil && now < lockoutUntil) {
      const remainingSec = Math.ceil((lockoutUntil - now) / 1000);
      return {
        success: false,
        error: `Locked out due to wrong PINs. Try again in ${remainingSec}s.`,
      };
    }

    if (!biometricEnabled) {
      return {
        success: false,
        error: 'Biometric unlock is not enabled in settings.',
      };
    }

    try {
      const result = await appLock.authenticateAsync('Unlock Tap a Day');
      if (result.success) {
        set({
          isLocked: false,
          failedAttempts: 0,
          lockoutUntil: null,
        });
        return { success: true };
      }
      return {
        success: false,
        error: result.error || 'Biometric authentication was cancelled or failed.',
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Biometric error',
      };
    }
  },

  lockApp: () => {
    if (get().isConfigured) {
      set({ isLocked: true });
    }
  },

  unlockApp: () => {
    set({ isLocked: false });
  },

  resetLock: async () => {
    try {
      await secureStore.deleteItem(SECURE_KEY_PIN_HASH);
      await secureStore.deleteItem(SECURE_KEY_PIN_SALT);
      await secureStore.deleteItem(SECURE_KEY_DECOY_PIN_HASH);
      await secureStore.deleteItem(SECURE_KEY_DECOY_PIN_SALT);
      await secureStore.deleteItem(SECURE_KEY_BIOMETRIC_ENABLED);
      await secureStore.deleteItem(SECURE_KEY_LOCK_CONFIGURED);
      if (localDb.setNamespace && localDb.getNamespace?.() !== 'primary') {
        await localDb.setNamespace('primary');
      }
    } catch {
      // Continue resetting in-memory state
    }
    set({
      isConfigured: false,
      isLocked: false,
      biometricEnabled: false,
      hasDecoyPin: false,
      activeVault: 'primary',
      failedAttempts: 0,
      lockoutUntil: null,
    });
  },

  getLockoutSecondsRemaining: () => {
    const { lockoutUntil } = get();
    if (!lockoutUntil) return 0;
    return Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000));
  },
}));
