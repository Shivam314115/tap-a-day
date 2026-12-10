import React from 'react';
import { Animated, Pressable, Text, View, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, MoodType } from '@/src/theme';
import { AnimatedInkCircle, usePressAnimation, useStampAnimation } from '@/src/animation';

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
  const { animatedStyle: pressStyle, pressHandlers } = usePressAnimation({
    scaleTo: 0.92,
    translateY: 0,
    haptic: 'selection',
    disabled: isFuture,
  });
  const stampStyle = useStampAnimation(isSelected, { fromScale: 0.9, haptic: false });

  const accessibilityLabel = `${dateString}, ${
    hasMemory && moodToken ? `${moodToken.label} mood` : 'No memory'
  }${isToday ? ', today' : ''}${isHighlight ? ', highlight' : ''}${isSelected ? ', selected' : ''}`;

  // Clean notebook planner styling:
  // - Today: pink circle outline
  // - Selected: violet circle outline / fill
  // - Memory present: small colored mood dot underneath
  // - Highlight: small star mark in corner
  const cellBorderColor = isSelected
    ? theme.colors.notebook.violet
    : isToday
      ? theme.colors.primary
      : 'transparent';
  const cellBorderWidth = isSelected || isToday ? 2 : 0;

  const cellBackground = isSelected
    ? theme.colors.notebook.violet
    : hasMemory && moodToken
      ? theme.colors.surface
      : 'transparent';

  const dayTextColor = isSelected
    ? theme.colors.onPrimary
    : isToday
      ? theme.colors.primary
      : theme.colors.onSurface;

  return (
    <Animated.View style={pressStyle}>
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        disabled={isFuture}
        onPress={onPress}
        onPressIn={pressHandlers.onPressIn}
        onPressOut={pressHandlers.onPressOut}
        style={({ pressed }) => [
          styles.touchContainer,
          {
            minWidth: theme.spacing.minTouchTarget,
            minHeight: theme.spacing.minTouchTarget,
            opacity: isFuture ? 0.32 : pressed ? 0.78 : 1,
          },
          style,
        ]}
      >
        <Animated.View
          style={[
            styles.cell,
            {
              width: theme.spacing.calendarCellSize,
              height: theme.spacing.calendarCellSize,
              borderRadius: theme.radii.full,
              backgroundColor: cellBackground,
              borderColor: isSelected ? 'transparent' : cellBorderColor,
              borderWidth: isSelected ? 0 : cellBorderWidth,
            },
            stampStyle,
          ]}
        >
          <AnimatedInkCircle
            size={theme.spacing.calendarCellSize}
            color={theme.colors.notebook.marginPink}
            active={isSelected}
            strokeWidth={2}
          />
          <Text
            style={[
              theme.typography.bodyMedium,
              styles.dayText,
              {
                color: dayTextColor,
                fontFamily:
                  isToday || isSelected ? theme.fonts.uiBold : theme.fonts.uiMedium,
              },
            ]}
          >
            {dayNumber}
          </Text>

          {/* Small mood dot indicator under day number when day has a memory */}
          {hasMemory && (
            <View
              style={[
                styles.moodDot,
                {
                  backgroundColor: moodToken
                    ? moodToken.fill
                    : theme.colors.notebook.marginPink,
                  borderColor: isSelected
                    ? theme.colors.onPrimary
                    : theme.colors.inkOutline,
                  borderRadius: theme.radii.full,
                },
              ]}
            />
          )}

          {isHighlight && (
            <Ionicons
              name="star"
              size={10}
              color={
                isSelected
                  ? theme.colors.notebook.highlight
                  : theme.colors.primary
              }
              style={styles.starIcon}
            />
          )}
        </Animated.View>
      </Pressable>
    </Animated.View>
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
    fontSize: 15,
    lineHeight: 19,
  },
  moodDot: {
    width: 6,
    height: 6,
    borderWidth: 0.75,
    marginTop: 2,
  },
  starIcon: {
    position: 'absolute',
    top: 3,
    right: 4,
  },
});
