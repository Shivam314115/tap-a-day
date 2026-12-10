import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@/src/theme';
import { getQuickCaptureRoute } from '@/src/features/quickCapture/quickCaptureRoutes';

export default function QuickCaptureRedirect() {
  const router = useRouter();
  const theme = useTheme();
  const { mode } = useLocalSearchParams<{ mode?: string }>();

  useEffect(() => {
    router.replace(getQuickCaptureRoute(mode) as never);
  }, [mode, router]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ActivityIndicator color={theme.colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
