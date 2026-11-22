import React from 'react';
import { StyleSheet, Text, View, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/theme';
import { PrimaryButton, SecondaryButton } from '@/src/components';
import { useAuthStore } from '@/src/features/auth';
import { Ionicons } from '@expo/vector-icons';

export default function WelcomeScreen() {
  const router = useRouter();
  const theme = useTheme();

  const handleGuestLogin = () => {
    useAuthStore.getState().setSession({
      access_token: 'demo-token',
      refresh_token: 'demo-refresh',
      expires_in: 3600,
      token_type: 'bearer',
      user: {
        id: 'test-user-id',
        app_metadata: {},
        user_metadata: { name: 'Guest Explorer' },
        aud: 'authenticated',
        created_at: new Date().toISOString(),
      },
    } as any);
    router.replace('/(tabs)/home' as any);
  };

  return (
    <ScrollView
      contentContainerStyle={[
        styles.scrollContainer,
        { backgroundColor: theme.colors.background },
      ]}
      bounces={false}
    >
      <View style={styles.content}>
        {/* Top Logo / Icon */}
        <View
          style={[
            styles.iconCircle,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderRadius: theme.radii.full,
              marginBottom: theme.spacing.xxl,
            },
          ]}
        >
          <Ionicons name="calendar-outline" size={48} color={theme.colors.primary} />
        </View>

        {/* Title and Tagline */}
        <Text style={[styles.title, { color: theme.colors.onSurface }]}>Tap a Day</Text>
        <Text style={[styles.tagline, { color: theme.colors.primary }]}>Tap a day. Relive it.</Text>

        <Text
          style={[
            styles.description,
            {
              color: theme.colors.onSurfaceMuted,
              marginTop: theme.spacing.lg,
              marginBottom: theme.spacing.xxxl,
            },
          ]}
        >
          A private memory calendar. Capture each day in under a minute with text, photos, and your
          voice. Share only with those who were there.
        </Text>

        {/* Value Proposition Highlights */}
        <View
          style={[
            styles.badgeContainer,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.md,
              padding: theme.spacing.lg,
              marginBottom: theme.spacing.xxxl,
            },
          ]}
        >
          <View style={styles.badgeRow}>
            <Ionicons name="lock-closed-outline" size={20} color={theme.colors.primary} />
            <Text style={[styles.badgeText, { color: theme.colors.onSurface }]}>
              Private by default. No ads. No feeds.
            </Text>
          </View>
          <View style={[styles.badgeRow, { marginTop: theme.spacing.md }]}>
            <Ionicons name="heart-outline" size={20} color={theme.colors.primary} />
            <Text style={[styles.badgeText, { color: theme.colors.onSurface }]}>
              Gentle streaks that never shame or punish.
            </Text>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actions}>
          <PrimaryButton
            title="Get started"
            onPress={() => router.push('/(auth)/sign-up?mode=signup' as any)}
            accessibilityLabel="Get started with Tap a Day"
          />

          <View style={{ height: theme.spacing.md }} />

          <SecondaryButton
            title="I already have an account"
            onPress={() => router.push('/(auth)/sign-up?mode=login' as any)}
            accessibilityLabel="Log in to existing account"
          />

          <View style={{ height: theme.spacing.md }} />

          <SecondaryButton
            title="Quick Test (Demo / Guest Mode)"
            onPress={handleGuestLogin}
            accessibilityLabel="Quick test in demo mode without login"
          />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 48,
  },
  content: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  iconCircle: {
    width: 96,
    height: 96,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 32,
    fontFamily: 'Lora_700Bold',
    textAlign: 'center',
  },
  tagline: {
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    marginTop: 6,
    textAlign: 'center',
  },
  description: {
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 22,
  },
  badgeContainer: {
    width: '100%',
    borderWidth: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  badgeText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    flex: 1,
  },
  actions: {
    width: '100%',
  },
});
