import React, { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useAppFonts, ThemeProvider } from '@/src/theme';
import { useAppLockStore, LockScreen } from '@/src/features/auth';

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore in environments where native splash is unavailable
});

export default function RootLayout() {
  const { fontsLoaded, fontError } = useAppFonts();
  const { isConfigured, isLocked, initializeLock, lockApp } = useAppLockStore();
  const appState = useRef(AppState.currentState);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync().catch(() => {
        // Ignore in test/dev environments
      });
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    void initializeLock();
  }, [initializeLock]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      if (
        appState.current &&
        appState.current.match(/inactive|background/) &&
        nextAppState === 'active'
      ) {
        // Resume from background -> lock app if configured
        lockApp();
      }
      appState.current = nextAppState;
    });

    return () => {
      subscription.remove();
    };
  }, [lockApp]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <ThemeProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
      </Stack>
      {isConfigured && isLocked && <LockScreen />}
    </ThemeProvider>
  );
}
