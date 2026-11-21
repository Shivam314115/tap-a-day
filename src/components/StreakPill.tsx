import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';

export interface StreakPillProps {
  currentStreak: number;
  isWelcomeBack?: boolean;
  style?: ViewStyle;
}

export function StreakPill({ currentStreak, isWelcomeBack = false, style }: StreakPillProps) {
  const theme = useTheme();

  const text = isWelcomeBack
    ? 'Welcome back'
    : currentStreak > 0
    ? `${currentStreak} day${currentStreak === 1 ? '' : 's'}`
    : 'Welcome';

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Streak status: ${text}`}
      style={[
        styles.pill,
        {
          backgroundColor: theme.colors.surfaceVariant,
          borderColor: theme.colors.outline,
          borderRadius: theme.radii.full,
          paddingHorizontal: theme.spacing.md,
          paddingVertical: theme.spacing.xs,
          minHeight: 32,
        },
        style,
      ]}
    >
      <Ionicons
        name="sparkles"
        size={14}
        color={theme.colors.primary}
        style={{ marginRight: 6 }}
      />
      <Text
        style={[
          theme.typography.label,
          {
            color: theme.colors.onSurface,
            fontFamily: theme.fonts.uiMedium,
          },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
});
