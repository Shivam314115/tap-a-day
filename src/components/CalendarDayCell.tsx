import React from 'react';
import { Pressable, Text, View, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, MoodType } from '@/src/theme';

export interface CalendarDayCellProps {
  dayNumber: number;
  dateString: string; // YYYY-MM-DD
  mood?: MoodType;
  isToday?: boolean;
  isSelected?: boolean;
  isHighlight?: boolean;
  isFuture?: boolean;
  hasMemory?: boolean;
  onPress?: () => void;
  style?: ViewStyle;
}

export function CalendarDayCell({
  dayNumber,
  dateString,
  mood,
  isToday = false,
  isSelected = false,
  isHighlight = false,
  isFuture = false,
  hasMemory = false,
  onPress,
  style,
}: CalendarDayCellProps) {
  const theme = useTheme();
  const moodToken = mood ? theme.moods[mood] : null;

  const moodFill = hasMemory && moodToken ? moodToken.fill : 'transparent';
  const moodText = hasMemory && moodToken ? moodToken.foreground : theme.colors.onSurface;

  const cellBorderColor = isToday
    ? theme.colors.primary
    : isSelected
      ? theme.colors.onSurface
      : 'transparent';
  const cellBorderWidth = isToday || isSelected ? 2 : 0;

  const accessibilityLabel = `${dateString}, ${
    hasMemory && moodToken ? `${moodToken.label} mood` : 'No memory'
  }${isToday ? ', today' : ''}${isHighlight ? ', highlight' : ''}${isSelected ? ', selected' : ''}`;

  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={isFuture}
      onPress={onPress}
      style={({ pressed }) => [
        styles.touchContainer,
        {
          minWidth: theme.spacing.minTouchTarget,
          minHeight: theme.spacing.minTouchTarget,
          opacity: isFuture ? 0.35 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <View
        style={[
          styles.cell,
          {
            width: theme.spacing.calendarCellSize,
            height: theme.spacing.calendarCellSize,
            borderRadius: theme.radii.full,
            backgroundColor:
              moodFill !== 'transparent'
                ? moodFill
                : isSelected
                  ? theme.colors.surfaceVariant
                  : 'transparent',
            borderColor: cellBorderColor,
            borderWidth: cellBorderWidth,
          },
        ]}
      >
        <Text
          style={[
            theme.typography.bodyMedium,
            styles.dayText,
            {
              color: moodText,
            },
          ]}
        >
          {dayNumber}
        </Text>

        {isHighlight && (
          <Ionicons
            name="star"
            size={10}
            color={moodText}
            style={styles.starIcon}
          />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touchContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  cell: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  dayText: {
    textAlign: 'center',
  },
  starIcon: {
    position: 'absolute',
    top: 4,
    right: 4,
  },
});
