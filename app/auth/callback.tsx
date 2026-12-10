import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { useTheme } from '@/src/theme';
import { NotebookBackground } from '@/src/components';
import { authRepository } from '@/src/features/auth/authRepository';
import { supabase } from '@/src/lib/supabase';
import { useAuthStore } from '@/src/features/auth/authStore';
import { isFeatureEnabled } from '@/src/config/features';

export default function AuthCallbackScreen() {
  const router = useRouter();
  const theme = useTheme();
  const cloudAccountEnabled = isFeatureEnabled('cloudAccount');
  const params = useLocalSearchParams<{
    code?: string;
    access_token?: string;
    refresh_token?: string;
  }>();

  useEffect(() => {
    let isMounted = true;

    async function handleCallback() {
      try {
        if (!cloudAccountEnabled) {
          return;
        }
        if (params.code) {
          const res = await supabase.auth.exchangeCodeForSession(params.code);
          if (res.data.session) {
            useAuthStore.getState().setSession(res.data.session);
          }
        } else if (params.access_token && params.refresh_token) {
          const res = await supabase.auth.setSession({
            access_token: params.access_token,
            refresh_token: params.refresh_token,
          });
          if (res.data.session) {
            useAuthStore.getState().setSession(res.data.session);
          }
        } else {
          const initialUrl = await Linking.getInitialURL();
          if (initialUrl) {
            await authRepository.handleAuthCallbackUrl(initialUrl);
          }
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
  }, [cloudAccountEnabled, params, router]);

  return (
    <NotebookBackground variant="subtlePaper">
      <View style={styles.container}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text
          style={[
            styles.text,
            { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
          ]}
        >
          Signing you in...
        </Text>
      </View>
    </NotebookBackground>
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
  },
});
