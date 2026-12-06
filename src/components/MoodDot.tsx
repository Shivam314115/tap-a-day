import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { useTheme, MoodType } from '@/src/theme';

export interface MoodDotProps {
  mood: MoodType;
  size?: number;
  style?: ViewStyle;
}

export function MoodDot({ mood, size = 10, style }: MoodDotProps) {
  const theme = useTheme();
  const moodToken = theme.moods[mood];

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${moodToken.label} mood indicator`}
      style={[
        styles.dot,
        {
          width: size,
          height: size,
          borderRadius: theme.radii.full,
          borderWidth: 1,
          borderColor: theme.colors.inkOutline,
          backgroundColor: moodToken.fill,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  dot: {
    alignSelf: 'center',
  },
});
