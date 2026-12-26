import React, { useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { useAppFonts, ThemeProvider, motion, useTheme } from '@/src/theme';
import { ErrorBoundary, StartupErrorFallback } from '@/src/components';
import { useReducedMotion } from '@/src/animation';
import { useAppLockStore, LockScreen, authRepository, useAuthStore } from '@/src/features/auth';
import { photoUploadQueue } from '@/src/features/photos';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { isCloudSyncEnabled } from '@/src/features/sync/cloudSyncConfig';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { initializeLocalSlmBridge } from '@/src/platform/localAi/llamaBridge';
import { useAiSettingsStore } from '@/src/features/aiActions/aiSettingsStore';
import {
  isFeatureEnabled,
  loadDevFeatureOverrides,
} from '@/src/config/features';
import { activateEntitlementSystem } from '@/src/features/billing';
import { initializePrivacyDiagnostics } from '@/src/features/diagnostics';
import {
  backgroundJobQueue,
  registerDefaultBackgroundJobs,
} from '@/src/features/background';

function ThemedStatusBar() {
  const theme = useTheme();
  return <StatusBar style={theme.isDark ? 'light' : 'dark'} />;
}

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore in environments where native splash is unavailable
});

export default function RootLayout() {
  const { fontsLoaded, fontError } = useAppFonts();
  const router = useRouter();
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const {
    isConfigured,
    isLocked,
    isInitializing: isLockInitializing,
    initializeLock,
    lockApp,
  } = useAppLockStore();
  const appState = useRef(AppState.currentState);

  const appBootReady = (fontsLoaded || Boolean(fontError)) && dbReady && !isLockInitializing;

  useEffect(() => {
    if (appBootReady) {
      void SplashScreen.hideAsync().catch(() => {
        // Ignore in test/dev environments
      });
    }
  }, [appBootReady]);

  useEffect(() => {
    let mounted = true;

    async function bootstrapApp() {
      try {
        await runLocalMigrations();
        await useAiSettingsStore.getState().loadSettings();
        if (typeof __DEV__ !== 'undefined' && __DEV__) {
          await loadDevFeatureOverrides();
        }
        if (mounted) {
          setDbError(null);
          setDbReady(true);
        }
        registerDefaultBackgroundJobs();
      } catch (err) {
        console.warn('Local SQLite migration warning:', err);
        if (mounted) {
          setDbError(
            err instanceof Error
              ? err.message
              : 'Unable to open your local journal database.',
          );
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
      await activateEntitlementSystem().catch(() => {});
      await initializePrivacyDiagnostics().catch(() => {});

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
  }, [initializeLock, retryNonce]);

  useEffect(() => {
    if (!isFeatureEnabled('cloudAccount')) return;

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
    if (!dbReady || !isFeatureEnabled('sharedTripCapsules')) return;

    const handleTripDeepLink = (url: string | null | undefined) => {
      if (url && url.toLowerCase().startsWith('tapaday://trip')) {
        router.push({ pathname: '/shared-trips' as any, params: { invite: url } });
      }
    };

    const sub = Linking.addEventListener('url', (event) => handleTripDeepLink(event.url));
    void Linking.getInitialURL().then(handleTripDeepLink);
    return () => {
      sub.remove();
    };
  }, [dbReady, router]);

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

  useEffect(() => {
    if (dbReady && !isLockInitializing && (!isConfigured || !isLocked)) {
      void backgroundJobQueue.recoverAndResume();
    } else if (isLocked) {
      backgroundJobQueue.pause();
    }
  }, [dbReady, isConfigured, isLocked, isLockInitializing]);

  const reducedMotion = useReducedMotion();

  if (!appBootReady) {
    return null;
  }

  return (
    <ThemeProvider>
      <ThemedStatusBar />
      <ErrorBoundary>
        {dbError ? (
          <StartupErrorFallback
            title="Could not open journal storage"
            message={dbError}
            onRetry={() => {
              setDbReady(false);
              setDbError(null);
              setRetryNonce((n) => n + 1);
            }}
            retryLabel="Retry Startup"
          />
        ) : (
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
        )}
        {isConfigured && isLocked && <LockScreen />}
      </ErrorBoundary>
    </ThemeProvider>
  );
}
