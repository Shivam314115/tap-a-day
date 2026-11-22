import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/theme';
import { PrimaryButton } from '@/src/components';
import { useAuthStore } from '@/src/features/auth';

export default function IndexScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { session, user, isInitialized } = useAuthStore();

  useEffect(() => {
    if (isInitialized && (session || user)) {
      router.replace('/(tabs)/home' as any);
    }
  }, [isInitialized, session, user, router]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Text style={[styles.title, { color: theme.colors.onSurface }]}>Tap a Day</Text>
      <Text style={[styles.subtitle, { color: theme.colors.onSurfaceMuted }]}>
        Tap a day. Relive it.
      </Text>
      <View style={styles.buttonWrapper}>
        <PrimaryButton
          title="Get Started"
          onPress={() => router.push('/(auth)/welcome' as any)}
          accessibilityLabel="Get Started with Tap a Day"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  title: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    fontWeight: 'bold',
  },
  subtitle: {
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    marginTop: 8,
  },
  buttonWrapper: {
    marginTop: 32,
    width: '100%',
    maxWidth: 280,
  },
  spacingBox: {
    height: 12,
  },
});
