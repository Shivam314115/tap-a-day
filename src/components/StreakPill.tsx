import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { StreakInfo } from '@/src/features/memories/streak';

export interface StreakPillProps {
  streak?: StreakInfo;
  currentStreak?: number;
  isWelcomeBack?: boolean;
  style?: ViewStyle;
}

export const StreakPill: React.FC<StreakPillProps> = ({
  streak,
  currentStreak,
  isWelcomeBack,
  style,
}) => {
  const theme = useTheme();

  const count = streak !== undefined ? streak.current : (currentStreak ?? 0);
  const isZeroOrWelcome =
    isWelcomeBack ||
    (streak ? streak.isWelcomeBack || streak.current === 0 : count === 0);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: isZeroOrWelcome
            ? theme.colors.surfaceVariant
            : theme.colors.primary,
        },
        style,
      ]}
      accessibilityRole="text"
      accessibilityLabel={
        isZeroOrWelcome ? 'Welcome back' : `${count} day streak`
      }
    >
      <Ionicons
        name={isZeroOrWelcome ? 'sparkles-outline' : 'flame'}
        size={14}
        color={
          isZeroOrWelcome
            ? theme.colors.onSurfaceMuted
            : theme.colors.onPrimary
        }
      />
      <Text
        style={[
          styles.text,
          {
            color: isZeroOrWelcome
              ? theme.colors.onSurfaceMuted
              : theme.colors.onPrimary,
          },
        ]}
      >
        {isZeroOrWelcome
          ? 'Welcome back'
          : `${count} ${count === 1 ? 'day' : 'days'}`}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    gap: 6,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
  },
});
