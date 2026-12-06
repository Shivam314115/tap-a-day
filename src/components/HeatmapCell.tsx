import React from 'react';
import { Pressable, StyleSheet, ViewStyle } from 'react-native';
import { useTheme, HeatmapLevel, getHeatmapLevel } from '@/src/theme';

export interface HeatmapCellProps {
  dateString: string;
  itemCount: number;
  level?: HeatmapLevel;
  size?: number;
  accessibilityLabel?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  style?: ViewStyle;
}

export function HeatmapCell({
  dateString,
  itemCount,
  level,
  size = 14,
  accessibilityLabel,
  onPress,
  onLongPress,
  style,
}: HeatmapCellProps) {
  const theme = useTheme();
  const effectiveLevel = level !== undefined ? level : getHeatmapLevel(itemCount);
  const cellColor = theme.heatmap[effectiveLevel];
  const label =
    accessibilityLabel ||
    `${dateString}, ${itemCount} items`;

  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.cell,
        {
          width: size,
          height: size,
          borderRadius: theme.radii.heatmapCell,
          borderWidth: 0.5,
          borderColor:
            effectiveLevel > 0
              ? theme.colors.notebook.violet
              : theme.colors.outline,
          backgroundColor: cellColor,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  cell: {
    margin: 1,
  },
});
