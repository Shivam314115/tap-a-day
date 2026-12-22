import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import WelcomeScreen from '../(auth)/welcome';
import SignUpScreen from '../(auth)/sign-up';
import InterestsScreen from '../(onboarding)/interests';
import { ThemeProvider } from '@/src/theme';
import * as featuresConfig from '@/src/config/features';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    replace: mockReplace,
  }),
  useLocalSearchParams: () => ({ mode: 'signup' }),
}));

describe('Auth & Onboarding Screens (Phase 2.4 Local-First Gating)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(featuresConfig, 'isFeatureEnabled').mockImplementation((key) => {
      if (key === 'cloudAccount') return false;
      return true;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('WelcomeScreen', () => {
    it('hides cloud sign-up/login buttons when cloudAccount flag is false', async () => {
      const { getByText, queryByText } = await render(
        <ThemeProvider>
          <WelcomeScreen />
        </ThemeProvider>,
      );

      expect(getByText('Tap a Day')).toBeTruthy();
      expect(getByText('Start Private Journal')).toBeTruthy();
      expect(queryByText('Get started')).toBeNull();
      expect(queryByText('I already have an account')).toBeNull();

      fireEvent.press(getByText('Start Private Journal'));
      expect(mockReplace).toHaveBeenCalledWith('/(onboarding)/first-memory');
    });

    it('renders cloud sign-up buttons when cloudAccount flag is explicitly enabled', async () => {
      jest.spyOn(featuresConfig, 'isFeatureEnabled').mockReturnValue(true);
      const { getByText } = await render(
        <ThemeProvider>
          <WelcomeScreen />
        </ThemeProvider>,
      );

      expect(getByText('Get started')).toBeTruthy();
      expect(getByText('I already have an account')).toBeTruthy();

      fireEvent.press(getByText('Get started'));
      expect(mockPush).toHaveBeenCalledWith('/(auth)/sign-up?mode=signup');
    });
  });

  describe('SignUpScreen', () => {
    it('shows offline local-first fallback when cloudAccount flag is false', async () => {
      const { getByText, queryByText } = await render(
        <ThemeProvider>
          <SignUpScreen />
        </ThemeProvider>,
      );

      expect(getByText('Local-First Journal')).toBeTruthy();
      expect(queryByText('Continue with Google')).toBeNull();
    });

    it('renders email/password and Google button when cloudAccount flag is enabled', async () => {
      jest.spyOn(featuresConfig, 'isFeatureEnabled').mockReturnValue(true);
      const { getByText } = await render(
        <ThemeProvider>
          <SignUpScreen />
        </ThemeProvider>,
      );

      expect(getByText('Create your diary')).toBeTruthy();
      expect(getByText('Email')).toBeTruthy();
      expect(getByText('Password')).toBeTruthy();
      expect(getByText('Continue with Google')).toBeTruthy();

      await act(async () => {
        fireEvent.press(getByText('Log In'));
      });
      await waitFor(() => {
        expect(getByText('Welcome back')).toBeTruthy();
      });
    });
  });

  describe('InterestsScreen', () => {
    it('renders optional personalization interests for Settings flow', async () => {
      const { getByText } = await render(
        <ThemeProvider>
          <InterestsScreen />
        </ThemeProvider>,
      );

      expect(getByText('Optional Personalization')).toBeTruthy();
      expect(getByText('What would you like to remember?')).toBeTruthy();
      expect(getByText('Trips')).toBeTruthy();
      expect(getByText('Daily life')).toBeTruthy();
      expect(getByText('Continue to Journal')).toBeTruthy();
    });
  });
});
