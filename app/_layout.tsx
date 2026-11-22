import React, { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Linking from 'expo-linking';
import { useAppFonts, ThemeProvider } from '@/src/theme';
import { useAppLockStore, LockScreen, authRepository, useAuthStore } from '@/src/features/auth';
import { photoUploadQueue } from '@/src/features/photos';
import { syncWorker } from '@/src/features/sync/syncWorker';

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
    void useAuthStore.getState().initialize();
    syncWorker.start();
    photoUploadQueue.start();

    return () => {
      syncWorker.stop();
      photoUploadQueue.stop();
    };
  }, [initializeLock]);

  useEffect(() => {
    const handleUrl = (event: { url: string }) => {
      if (event.url && (event.url.includes('access_token') || event.url.includes('code='))) {
        void authRepository.handleAuthCallbackUrl(event.url);
      }
    };

    const linkSub = Linking.addEventListener('url', handleUrl);
    void Linking.getInitialURL().then((url) => {
      if (url && (url.includes('access_token') || url.includes('code='))) {
        void authRepository.handleAuthCallbackUrl(url);
      }
    });

    return () => {
      linkSub.remove();
    };
  }, []);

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
