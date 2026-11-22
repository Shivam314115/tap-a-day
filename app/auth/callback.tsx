import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { useTheme } from '@/src/theme';
import { authRepository } from '@/src/features/auth/authRepository';

export default function AuthCallbackScreen() {
  const router = useRouter();
  const theme = useTheme();

  useEffect(() => {
    let isMounted = true;

    async function handleCallback() {
      try {
        const initialUrl = await Linking.getInitialURL();
        if (initialUrl && initialUrl.includes('callback')) {
          await authRepository.handleAuthCallbackUrl(initialUrl);
        }
      } finally {
        if (isMounted) {
          router.replace('/(tabs)/home' as any);
        }
      }
    }

    void handleCallback();

    return () => {
      isMounted = false;
    };
  }, [router]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ActivityIndicator size="large" color={theme.colors.primary} />
      <Text style={[styles.text, { color: theme.colors.onSurfaceMuted }]}>
        Signing you in...
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  text: {
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
  },
});
