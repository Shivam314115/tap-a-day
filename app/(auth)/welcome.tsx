import React from 'react';
import { StyleSheet, Text, View, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/theme';
import {
  PrimaryButton,
  SecondaryButton,
  NotebookBackground,
  PaperNote,
  PaperDivider,
} from '@/src/components';
import { Ionicons } from '@expo/vector-icons';
import { isFeatureEnabled } from '@/src/config/features';

export default function WelcomeScreen() {
  const router = useRouter();
  const theme = useTheme();
  const cloudAccountEnabled = isFeatureEnabled('cloudAccount');

  return (
    <NotebookBackground variant="fullNotebook" marginLeft={34}>
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        bounces={false}
      >
        <View style={styles.content}>
          {/* Notebook Cover Seal */}
          <View
            style={[
              styles.iconCircle,
              theme.shadows.paper,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.primary,
                borderRadius: theme.radii.full,
                marginBottom: theme.spacing.lg,
              },
            ]}
          >
            <Ionicons name="book-outline" size={38} color={theme.colors.primary} />
          </View>

          <Text
            style={[
              styles.masthead,
              { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
            ]}
          >
            PRIVATE MEMORY JOURNAL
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
              styles.tagline,
              {
                color: theme.colors.onSurface,
                fontFamily: theme.fonts.uiMedium,
              },
            ]}
          >
            Tap a day. Relive it.
          </Text>

          <PaperDivider ornamental />

          <Text
            style={[
              styles.description,
              {
                color: theme.colors.onSurfaceMuted,
                fontFamily: theme.fonts.ui,
                marginBottom: theme.spacing.xl,
              },
            ]}
          >
            A private local-first memory calendar. Capture each day in under a minute with notes,
            photos, videos, and your voice.
          </Text>

          {/* Value Proposition Paper Note */}
          <PaperNote withTape accentEdge="violet" style={styles.noteWrapper}>
            <View style={styles.badgeRow}>
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color={theme.colors.notebook.violet}
              />
              <Text
                style={[
                  styles.badgeText,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                Private by default. No ads. No feeds.
              </Text>
            </View>
            <View style={[styles.badgeRow, { marginTop: theme.spacing.md }]}>
              <Ionicons
                name="heart-outline"
                size={18}
                color={theme.colors.primary}
              />
              <Text
                style={[
                  styles.badgeText,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                Celebrate days remembered at your own pace.
              </Text>
            </View>
          </PaperNote>

          {/* Action Buttons */}
          <View style={styles.actions}>
            <PrimaryButton
              title={cloudAccountEnabled ? 'Start Private Journal (Offline)' : 'Start Private Journal'}
              onPress={() =>
                router.replace(
                  (cloudAccountEnabled ? '/(tabs)/home' : '/(onboarding)/first-memory') as any,
                )
              }
              accessibilityLabel="Start Private Journal Offline on this device"
            />

            {cloudAccountEnabled && (
              <>
                <View style={{ height: theme.spacing.md }} />

                <SecondaryButton
                  title="Get started"
                  onPress={() => router.push('/(auth)/sign-up?mode=signup' as any)}
                  accessibilityLabel="Get started with Tap a Day"
                />

                <View style={{ height: theme.spacing.sm }} />

                <SecondaryButton
                  title="I already have an account"
                  onPress={() => router.push('/(auth)/sign-up?mode=login' as any)}
                  accessibilityLabel="Log in to existing account"
                />
              </>
            )}
          </View>
        </View>
      </ScrollView>
    </NotebookBackground>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 26,
    paddingVertical: 48,
  },
  content: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  iconCircle: {
    width: 78,
    height: 78,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  masthead: {
    fontSize: 11,
    letterSpacing: 1.5,
    marginBottom: 6,
  },
  title: {
    fontSize: 44,
    lineHeight: 52,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 20,
    lineHeight: 26,
    marginTop: 4,
    textAlign: 'center',
  },
  description: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  noteWrapper: {
    width: '100%',
    marginBottom: 26,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  badgeText: {
    fontSize: 14,
    flex: 1,
  },
  actions: {
    width: '100%',
  },
});
