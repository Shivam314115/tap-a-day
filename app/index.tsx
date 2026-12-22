import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/theme';
import {
  PrimaryButton,
  NotebookBackground,
  PaperNote,
  PaperDivider,
} from '@/src/components';
import { useAuthStore, useAppLockStore } from '@/src/features/auth';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { isFeatureEnabled } from '@/src/config/features';

export default function IndexScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { session, user, isInitialized } = useAuthStore();
  const { isConfigured: isLockConfigured, isInitializing: isLockInitializing } =
    useAppLockStore();
  const cloudAccountEnabled = isFeatureEnabled('cloudAccount');

  useEffect(() => {
    if (isLockInitializing) return;
    let mounted = true;
    async function checkLocalOrAuthEntry() {
      if (cloudAccountEnabled && isInitialized && (session || user)) {
        router.replace('/(tabs)/home' as any);
        return;
      }

      try {
        const [onboardingDone, recent] = await Promise.all([
          AsyncStorage.getItem('tap_a_day_onboarding_done').catch(() => null),
          localMemoryRepository.getRecentMemories(1),
        ]);
        if (!mounted) return;
        if (
          onboardingDone === 'true' ||
          isLockConfigured ||
          (Array.isArray(recent) && recent.length > 0)
        ) {
          router.replace('/(tabs)/home' as any);
        }
      } catch {
        // Stay on welcome landing if no local DB yet
      }
    }
    void checkLocalOrAuthEntry();
    return () => {
      mounted = false;
    };
  }, [
    cloudAccountEnabled,
    isInitialized,
    isLockConfigured,
    isLockInitializing,
    session,
    user,
    router,
  ]);

  return (
    <NotebookBackground variant="fullNotebook" marginLeft={34}>
      <View style={styles.container}>
        <PaperNote withTape accentEdge="pink" style={styles.coverCard}>
          <Text
            style={[
              styles.masthead,
              { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
            ]}
          >
            PERSONAL JOURNAL
          </Text>
          <Text
            style={[
              styles.title,
              {
                color: theme.colors.onSurface,
                fontFamily: theme.fonts.handwrittenCursive,
              },
            ]}
          >
            Tap a Day
          </Text>
          <Text
            style={[
              styles.subtitle,
              {
                color: theme.colors.onSurfaceMuted,
                fontFamily: theme.fonts.uiMedium,
              },
            ]}
          >
            Tap a day. Relive it.
          </Text>

          <PaperDivider ornamental />

          <View style={styles.buttonWrapper}>
            <PrimaryButton
              title="Get Started"
              onPress={() =>
                router.push(
                  (cloudAccountEnabled ? '/(auth)/welcome' : '/(onboarding)/first-memory') as any,
                )
              }
              accessibilityLabel="Get Started with Tap a Day"
            />
          </View>
        </PaperNote>
      </View>
    </NotebookBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  coverCard: {
    width: '100%',
    maxWidth: 340,
  },
  masthead: {
    fontSize: 11,
    letterSpacing: 1.5,
    textAlign: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 42,
    lineHeight: 50,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 19,
    lineHeight: 26,
    textAlign: 'center',
    marginTop: 4,
  },
  buttonWrapper: {
    marginTop: 8,
    width: '100%',
  },
});
