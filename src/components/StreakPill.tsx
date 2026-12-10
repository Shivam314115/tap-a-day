import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { StreakInfo } from '@/src/features/memories/streak';

export interface StreakPillProps {
  streak?: StreakInfo;
  currentStreak?: number;
  isWelcomeBack?: boolean;
  daysThisYear?: number;
  style?: ViewStyle;
}

export const StreakPill: React.FC<StreakPillProps> = ({
  streak,
  currentStreak,
  isWelcomeBack,
  daysThisYear,
  style,
}) => {
  const theme = useTheme();

  if (typeof daysThisYear === 'number') {
    const labelText = `${daysThisYear} ${daysThisYear === 1 ? 'day' : 'days'} remembered this year`;
    return (
      <View
        style={[
          styles.container,
          theme.shadows.paper,
          {
            backgroundColor:
              daysThisYear > 0
                ? theme.colors.notebook.softGreen
                : theme.colors.surface,
            borderColor: theme.colors.inkOutline,
            borderWidth: 1,
            borderRadius: theme.radii.full,
          },
          style,
        ]}
        accessibilityRole="text"
        accessibilityLabel={labelText}
      >
        <Ionicons
          name="book-outline"
          size={14}
          color={theme.colors.notebook.ink}
        />
        <Text
          style={[
            styles.text,
            {
              color: theme.colors.notebook.ink,
              fontFamily: theme.fonts.uiSemiBold,
            },
          ]}
        >
          {labelText}
        </Text>
      </View>
    );
  }

  const count = streak !== undefined ? streak.current : (currentStreak ?? 0);
  const isZeroOrWelcome =
    isWelcomeBack ||
    (streak ? streak.isWelcomeBack || streak.current === 0 : count === 0);

  return (
    <View
      style={[
        styles.container,
        theme.shadows.paper,
        {
          backgroundColor: isZeroOrWelcome
            ? theme.colors.surface
            : theme.colors.notebook.softGreen,
          borderColor: theme.colors.inkOutline,
          borderWidth: 1,
          borderRadius: theme.radii.full,
        },
        style,
      ]}
      accessibilityRole="text"
      accessibilityLabel={
        isZeroOrWelcome ? 'Welcome back' : `${count} day streak`
      }
    >
      <Ionicons
        name={isZeroOrWelcome ? 'sparkles-outline' : 'flame-outline'}
        size={14}
        color={theme.colors.notebook.ink}
      />
      <Text
        style={[
          styles.text,
          {
            color: theme.colors.notebook.ink,
            fontFamily: theme.fonts.uiSemiBold,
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
    paddingHorizontal: 12,
    paddingVertical: 5,
    gap: 6,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 12,
  },
});
