import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/src/theme';
import { PrimaryButton, SecondaryButton } from '@/src/components';

export default function IndexScreen() {
  const router = useRouter();
  const theme = useTheme();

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
        <View style={styles.spacingBox} />
        <SecondaryButton
          title="Explore Design Gallery"
          onPress={() => router.push('/(dev)/gallery')}
          accessibilityLabel="Explore Design Gallery"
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
