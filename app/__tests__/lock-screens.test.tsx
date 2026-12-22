import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import { Alert } from 'react-native';
import LockSetupScreen from '../(onboarding)/lock-setup';
import { LockScreen, useAppLockStore } from '@/src/features/auth';
import { ThemeProvider } from '@/src/theme';

// Mock expo-router
const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
}));

describe('Lock Screens UI (T3.3)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await useAppLockStore.getState().resetLock();
  });

  describe('LockSetupScreen', () => {
    it('renders step indicator, PIN fields and continue button', async () => {
      const { getByText, getByPlaceholderText } = await render(
        <ThemeProvider>
          <LockSetupScreen />
        </ThemeProvider>,
      );

      expect(getByText('Protect your memories')).toBeTruthy();
      expect(getByText('Step 3 of 3')).toBeTruthy();
      expect(getByPlaceholderText('Enter 4-digit PIN')).toBeTruthy();
      expect(getByPlaceholderText('Re-enter your 4-digit PIN')).toBeTruthy();
      expect(getByText('Set PIN & Finish')).toBeTruthy();
      expect(getByText('Skip Lock for Now')).toBeTruthy();
    });

    it('shows error if PIN is less than 4 digits', async () => {
      const { getByText, getByPlaceholderText } = await render(
        <ThemeProvider>
          <LockSetupScreen />
        </ThemeProvider>,
      );

      await act(async () => {
        fireEvent.changeText(getByPlaceholderText('Enter 4-digit PIN'), '123');
        fireEvent.changeText(getByPlaceholderText('Re-enter your 4-digit PIN'), '123');
      });

      await act(async () => {
        fireEvent.press(getByText('Set PIN & Finish'));
      });

      await waitFor(() => {
        expect(getByText('Please enter a 4-digit numeric PIN.')).toBeTruthy();
      });
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('shows error if PIN and confirm PIN do not match', async () => {
      const { getByText, getByPlaceholderText } = await render(
        <ThemeProvider>
          <LockSetupScreen />
        </ThemeProvider>,
      );

      await act(async () => {
        fireEvent.changeText(getByPlaceholderText('Enter 4-digit PIN'), '1234');
        fireEvent.changeText(getByPlaceholderText('Re-enter your 4-digit PIN'), '9999');
      });

      await act(async () => {
        fireEvent.press(getByText('Set PIN & Finish'));
      });

      await waitFor(() => {
        expect(getByText('PINs do not match. Please verify your PIN.')).toBeTruthy();
      });
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('successfully configures lock and finishes onboarding into home', async () => {
      const { getByText, getByPlaceholderText } = await render(
        <ThemeProvider>
          <LockSetupScreen />
        </ThemeProvider>,
      );

      await act(async () => {
        fireEvent.changeText(getByPlaceholderText('Enter 4-digit PIN'), '2580');
        fireEvent.changeText(getByPlaceholderText('Re-enter your 4-digit PIN'), '2580');
      });

      await act(async () => {
        fireEvent.press(getByText('Set PIN & Finish'));
      });

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
      });
      expect(useAppLockStore.getState().isConfigured).toBe(true);
    });

    it('allows skipping lock setup to complete onboarding into home', async () => {
      const { getByLabelText } = await render(
        <ThemeProvider>
          <LockSetupScreen />
        </ThemeProvider>,
      );

      await act(async () => {
        fireEvent.press(getByLabelText('Skip app lock setup'));
      });

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)/home');
      });
    });
  });

  describe('LockScreen (Enforcement & Unlock)', () => {
    beforeEach(async () => {
      await useAppLockStore.getState().setupLock('1234', false);
      useAppLockStore.getState().lockApp();
    });

    it('renders padlock, keypad numbers, and forgot pin button', async () => {
      const { getByText, getByLabelText } = await render(
        <ThemeProvider>
          <LockScreen />
        </ThemeProvider>,
      );

      expect(getByText('Tap a Day')).toBeTruthy();
      expect(getByText('Enter your PIN to unlock')).toBeTruthy();
      expect(getByLabelText('Number 1')).toBeTruthy();
      expect(getByLabelText('Number 9')).toBeTruthy();
      expect(getByText('Forgot PIN? (Re-authenticate)')).toBeTruthy();
    });

    it('unlocks when 4 digits of correct PIN are pressed', async () => {
      const { getByLabelText } = await render(
        <ThemeProvider>
          <LockScreen />
        </ThemeProvider>,
      );

      await act(async () => {
        fireEvent.press(getByLabelText('Number 1'));
        fireEvent.press(getByLabelText('Number 2'));
        fireEvent.press(getByLabelText('Number 3'));
        fireEvent.press(getByLabelText('Number 4'));
      });

      await waitFor(() => {
        expect(useAppLockStore.getState().isLocked).toBe(false);
      });
    });

    it('shows error message when incorrect PIN is entered', async () => {
      const { getByLabelText, getByText } = await render(
        <ThemeProvider>
          <LockScreen />
        </ThemeProvider>,
      );

      await act(async () => {
        fireEvent.press(getByLabelText('Number 9'));
        fireEvent.press(getByLabelText('Number 9'));
        fireEvent.press(getByLabelText('Number 9'));
        fireEvent.press(getByLabelText('Number 9'));
      });

      await waitFor(() => {
        expect(getByText(/Incorrect PIN/)).toBeTruthy();
      });
      expect(useAppLockStore.getState().isLocked).toBe(true);
    });

    it('triggers forgot PIN confirmation alert', async () => {
      const alertSpy = jest.spyOn(Alert, 'alert');
      const { getByText } = await render(
        <ThemeProvider>
          <LockScreen />
        </ThemeProvider>,
      );

      fireEvent.press(getByText('Forgot PIN? (Re-authenticate)'));
      expect(alertSpy).toHaveBeenCalledWith(
        'Forgot PIN?',
        expect.stringContaining('sign in again'),
        expect.any(Array),
      );
    });
  });
});
