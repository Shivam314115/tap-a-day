import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/src/theme';

export default function IndexScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Tap a Day</Text>
      <Text style={styles.subtitle}>Tap a day. Relive it.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.light.background,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.light.onSurface,
  },
  subtitle: {
    fontSize: 16,
    color: colors.light.onSurfaceMuted,
    marginTop: 8,
  },
});
