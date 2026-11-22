import { useAppLockStore, MAX_PIN_ATTEMPTS } from '../appLockStore';
import { secureStore, appLock } from '@/src/platform';

describe('App Lock Store & Security Policy (T3.3)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.useRealTimers();
    await useAppLockStore.getState().resetLock();
  });

  describe('PIN Setup', () => {
    it('rejects PINs that are not exactly 4 digits or non-digits', async () => {
      const store = useAppLockStore.getState();
      expect(await store.setupLock('12', false)).toBe(false);
      expect(await store.setupLock('12345', false)).toBe(false);
      expect(await store.setupLock('123456', false)).toBe(false);
      expect(await store.setupLock('abcd', false)).toBe(false);
      expect(useAppLockStore.getState().isConfigured).toBe(false);
    });

    it('sets up 4-digit PIN with salt and hash in secure store', async () => {
      const store = useAppLockStore.getState();
      const success = await store.setupLock('1234', true);
      expect(success).toBe(true);

      const state = useAppLockStore.getState();
      expect(state.isConfigured).toBe(true);
      expect(state.isLocked).toBe(false);
      expect(state.biometricEnabled).toBe(true);

      // Verify items saved in secure store
      const hash = await secureStore.getItem('tap_a_day_pin_hash');
      const salt = await secureStore.getItem('tap_a_day_pin_salt');
      expect(hash).toBeTruthy();
      expect(salt).toBeTruthy();
      // Ensure raw PIN is never stored
      expect(hash).not.toBe('1234');
    });
  });

  describe('Cold Start Lock Enforcement', () => {
    it('sets isLocked = true when initializing with a configured lock', async () => {
      // Set up lock first
      await useAppLockStore.getState().setupLock('4321', false);

      // Simulate cold start
      await useAppLockStore.getState().initializeLock();

      const state = useAppLockStore.getState();
      expect(state.isConfigured).toBe(true);
      expect(state.isLocked).toBe(true);
    });

    it('sets isLocked = false when initializing without configured lock', async () => {
      await useAppLockStore.getState().initializeLock();

      const state = useAppLockStore.getState();
      expect(state.isConfigured).toBe(false);
      expect(state.isLocked).toBe(false);
    });
  });

  describe('PIN Verification & Backoff Lockout (AC: 5 wrong attempts)', () => {
    beforeEach(async () => {
      await useAppLockStore.getState().setupLock('1234', false);
      useAppLockStore.getState().lockApp();
    });

    it('unlocks successfully with the correct PIN', async () => {
      const res = await useAppLockStore.getState().unlockWithPin('1234');
      expect(res.success).toBe(true);
      expect(useAppLockStore.getState().isLocked).toBe(false);
      expect(useAppLockStore.getState().failedAttempts).toBe(0);
    });

    it('tracks failed attempts and enforces 30s lockout after 5 consecutive failures', async () => {
      const store = useAppLockStore.getState();

      // Attempts 1 through 4
      for (let i = 1; i <= 4; i++) {
        const res = await store.unlockWithPin('0000');
        expect(res.success).toBe(false);
        expect(res.lockedOut).toBe(false);
        expect(res.remainingAttempts).toBe(MAX_PIN_ATTEMPTS - i);
        expect(useAppLockStore.getState().isLocked).toBe(true);
      }

      // 5th attempt triggers lockout
      const fifthRes = await store.unlockWithPin('0000');
      expect(fifthRes.success).toBe(false);
      expect(fifthRes.lockedOut).toBe(true);
      expect(fifthRes.remainingAttempts).toBe(0);

      const state = useAppLockStore.getState();
      expect(state.lockoutUntil).not.toBeNull();
      expect(state.lockoutUntil!).toBeGreaterThan(Date.now());
      expect(store.getLockoutSecondsRemaining()).toBeGreaterThan(0);

      // Even correct PIN is blocked during lockout
      const blockedRes = await store.unlockWithPin('1234');
      expect(blockedRes.success).toBe(false);
      expect(blockedRes.lockedOut).toBe(true);
      expect(useAppLockStore.getState().isLocked).toBe(true);
    });

    it('resets lockout and unlocks after duration passes', async () => {
      jest.useFakeTimers();
      const store = useAppLockStore.getState();

      // Fail 5 times
      for (let i = 0; i < 5; i++) {
        await store.unlockWithPin('9999');
      }

      expect(useAppLockStore.getState().lockoutUntil).not.toBeNull();

      // Fast forward 31 seconds
      jest.advanceTimersByTime(31 * 1000);

      // Now correct PIN succeeds
      const res = await store.unlockWithPin('1234');
      expect(res.success).toBe(true);
      expect(useAppLockStore.getState().isLocked).toBe(false);
      expect(useAppLockStore.getState().failedAttempts).toBe(0);
    });
  });

  describe('Biometric Unlock', () => {
    it('rejects biometrics if not enabled in settings', async () => {
      await useAppLockStore.getState().setupLock('1234', false);
      useAppLockStore.getState().lockApp();

      const res = await useAppLockStore.getState().unlockWithBiometrics();
      expect(res.success).toBe(false);
      expect(res.error).toContain('not enabled');
    });

    it('unlocks with biometrics when enabled', async () => {
      await useAppLockStore.getState().setupLock('1234', true);
      useAppLockStore.getState().lockApp();

      const res = await useAppLockStore.getState().unlockWithBiometrics();
      expect(res.success).toBe(true);
      expect(useAppLockStore.getState().isLocked).toBe(false);
    });

    it('handles biometric failure', async () => {
      await useAppLockStore.getState().setupLock('1234', true);
      useAppLockStore.getState().lockApp();

      jest.spyOn(appLock, 'authenticateAsync').mockResolvedValueOnce({
        success: false,
        error: 'Fingerprint not recognized',
      });

      const res = await useAppLockStore.getState().unlockWithBiometrics();
      expect(res.success).toBe(false);
      expect(res.error).toBe('Fingerprint not recognized');
      expect(useAppLockStore.getState().isLocked).toBe(true);
    });
  });

  describe('Lifecycle and Lock App', () => {
    it('lockApp sets isLocked to true only if configured', () => {
      useAppLockStore.getState().lockApp();
      expect(useAppLockStore.getState().isLocked).toBe(false);

      useAppLockStore.setState({ isConfigured: true, isLocked: false });
      useAppLockStore.getState().lockApp();
      expect(useAppLockStore.getState().isLocked).toBe(true);
    });

    it('resetLock clears all secure store keys and resets state', async () => {
      await useAppLockStore.getState().setupLock('1234', true);
      expect(useAppLockStore.getState().isConfigured).toBe(true);

      await useAppLockStore.getState().resetLock();
      expect(useAppLockStore.getState().isConfigured).toBe(false);
      expect(useAppLockStore.getState().isLocked).toBe(false);
      expect(await secureStore.getItem('tap_a_day_pin_hash')).toBeNull();
    });
  });
});
