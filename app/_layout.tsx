import React, { useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Linking from 'expo-linking';
import { useAppFonts, ThemeProvider, motion } from '@/src/theme';
import { useReducedMotion } from '@/src/animation';
import { useAppLockStore, LockScreen, authRepository, useAuthStore } from '@/src/features/auth';
import { photoUploadQueue } from '@/src/features/photos';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { isCloudSyncEnabled } from '@/src/features/sync/cloudSyncConfig';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { initializeLocalSlmBridge } from '@/src/platform/localAi/llamaBridge';
import { useAiSettingsStore } from '@/src/features/aiActions/aiSettingsStore';

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore in environments where native splash is unavailable
});

export default function RootLayout() {
  const { fontsLoaded, fontError } = useAppFonts();
  const [dbReady, setDbReady] = useState(false);
  const { isConfigured, isLocked, initializeLock, lockApp } = useAppLockStore();
  const appState = useRef(AppState.currentState);

  useEffect(() => {
    if ((fontsLoaded || fontError) && dbReady) {
      void SplashScreen.hideAsync().catch(() => {
        // Ignore in test/dev environments
      });
    }
  }, [fontsLoaded, fontError, dbReady]);

  useEffect(() => {
    let mounted = true;
    async function bootstrapApp() {
      try {
        await runLocalMigrations();
        await useAiSettingsStore.getState().loadSettings();
      } catch (err) {
        console.warn('Local SQLite migration warning:', err);
      } finally {
        if (mounted) {
          setDbReady(true);
        }
      }

      try {
        initializeLocalSlmBridge();
      } catch (err) {
        console.warn('Local SLM bridge notice:', err);
      }

      await initializeLock();
      await useAuthStore.getState().initialize();

      if (isCloudSyncEnabled()) {
        syncWorker.start();
        photoUploadQueue.start();
      }
    }

    void bootstrapApp();

    return () => {
      mounted = false;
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

  const reducedMotion = useReducedMotion();

  if ((!fontsLoaded && !fontError) || !dbReady) {
    return null;
  }

  return (
    <ThemeProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          gestureEnabled: true,
          animation: reducedMotion ? 'none' : 'slide_from_right',
          animationDuration: reducedMotion ? 0 : motion.duration.pageTransition,
        }}
      >
        <Stack.Screen
          name="index"
          options={{ animation: reducedMotion ? 'none' : 'fade' }}
        />
        <Stack.Screen
          name="(tabs)"
          options={{ animation: reducedMotion ? 'none' : 'fade' }}
        />
        <Stack.Screen
          name="write"
          options={{ animation: reducedMotion ? 'none' : 'fade_from_bottom' }}
        />
        <Stack.Screen
          name="photos"
          options={{ animation: reducedMotion ? 'none' : 'fade_from_bottom' }}
        />
        <Stack.Screen
          name="video"
          options={{ animation: reducedMotion ? 'none' : 'fade_from_bottom' }}
        />
        <Stack.Screen
          name="voice"
          options={{ animation: reducedMotion ? 'none' : 'fade_from_bottom' }}
        />
        <Stack.Screen
          name="place"
          options={{ animation: reducedMotion ? 'none' : 'fade_from_bottom' }}
        />
      </Stack>
      {isConfigured && isLocked && <LockScreen />}
    </ThemeProvider>
  );
}
