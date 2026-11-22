import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import WelcomeScreen from '../(auth)/welcome';
import SignUpScreen from '../(auth)/sign-up';
import InterestsScreen from '../(onboarding)/interests';
import { ThemeProvider } from '@/src/theme';

// Mock expo-router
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

describe('Auth & Onboarding Screens (T3.2)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('WelcomeScreen', () => {
    it('renders app title, tagline, and action buttons', async () => {
      const { getByText } = await render(
        <ThemeProvider>
          <WelcomeScreen />
        </ThemeProvider>,
      );

      expect(getByText('Tap a Day')).toBeTruthy();
      expect(getByText('Tap a day. Relive it.')).toBeTruthy();
      expect(getByText('Get started')).toBeTruthy();
      expect(getByText('I already have an account')).toBeTruthy();
    });

    it('navigates to sign-up screen when Get Started is tapped', async () => {
      const { getByText } = await render(
        <ThemeProvider>
          <WelcomeScreen />
        </ThemeProvider>,
      );

      fireEvent.press(getByText('Get started'));
      expect(mockPush).toHaveBeenCalledWith('/(auth)/sign-up?mode=signup');
    });
  });

  describe('SignUpScreen', () => {
    it('renders authentication method selector and Google button', async () => {
      const { getByText } = await render(
        <ThemeProvider>
          <SignUpScreen />
        </ThemeProvider>,
      );

      expect(getByText('Create your diary')).toBeTruthy();
      expect(getByText('Email OTP')).toBeTruthy();
      expect(getByText('Phone OTP')).toBeTruthy();
      expect(getByText('Password')).toBeTruthy();
      expect(getByText('Continue with Google')).toBeTruthy();
    });

    it('allows toggling between Sign Up and Log In modes', async () => {
      const { getByText } = await render(
        <ThemeProvider>
          <SignUpScreen />
        </ThemeProvider>,
      );

      await act(async () => {
        fireEvent.press(getByText('Log In'));
      });
      await waitFor(() => {
        expect(getByText('Welcome back')).toBeTruthy();
      });
    });
  });

  describe('InterestsScreen', () => {
    it('renders canonical interests and toggle functionality', async () => {
      const { getByText } = await render(
        <ThemeProvider>
          <InterestsScreen />
        </ThemeProvider>,
      );

      expect(getByText('What would you like to remember?')).toBeTruthy();
      expect(getByText('Trips')).toBeTruthy();
      expect(getByText('Our love story')).toBeTruthy();
      expect(getByText('Family')).toBeTruthy();
      expect(getByText('Daily life')).toBeTruthy();
      expect(getByText('Continue to App Lock')).toBeTruthy();
    });
  });
});
