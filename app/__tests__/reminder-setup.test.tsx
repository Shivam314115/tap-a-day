import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import ReminderSetupScreen from '../(onboarding)/reminder-setup';
import { ThemeProvider } from '@/src/theme';
import { useNotificationStore } from '@/src/features/notifications';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: jest.fn(),
  }),
}));

describe('ReminderSetupScreen (T3.4)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders step indicator, presets, toggle, and continue button', async () => {
    const { getByText } = await render(
      <ThemeProvider>
        <ReminderSetupScreen />
      </ThemeProvider>,
    );

    expect(getByText('Step 2 of 3')).toBeTruthy();
    expect(getByText('When should we nudge you?')).toBeTruthy();
    expect(getByText('Daily Reminder')).toBeTruthy();
    expect(getByText('Morning reflection')).toBeTruthy();
    expect(getByText('Evening wrap-up (Recommended)')).toBeTruthy();
    expect(getByText('Continue')).toBeTruthy();
  });

  it('selects preset and advances to lock setup', async () => {
    const saveSpy = jest
      .spyOn(useNotificationStore.getState(), 'saveReminderPreference')
      .mockResolvedValue(true);

    const { getByText } = await render(
      <ThemeProvider>
        <ReminderSetupScreen />
      </ThemeProvider>,
    );

    await act(async () => {
      fireEvent.press(getByText('Morning reflection'));
    });

    await act(async () => {
      fireEvent.press(getByText('Continue'));
    });

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith(
        expect.any(String),
        9,
        0,
        true,
      );
      expect(mockPush).toHaveBeenCalledWith('/(onboarding)/lock-setup');
    });
  });
});
