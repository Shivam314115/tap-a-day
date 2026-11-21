import React from 'react';
import { Pressable, Text, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, MoodType } from '@/src/theme';

export interface MoodChipProps {
  mood: MoodType;
  isSelected?: boolean;
  onPress?: () => void;
  style?: ViewStyle;
}

const GLYPH_MAP: Record<MoodType, keyof typeof Ionicons.glyphMap> = {
  happy: 'happy-outline',
  calm: 'water-outline',
  excited: 'sparkles-outline',
  grateful: 'leaf-outline',
  tired: 'moon-outline',
  sad: 'rainy-outline',
  anxious: 'pulse-outline',
  loved: 'heart-outline',
};

export function MoodChip({ mood, isSelected = false, onPress, style }: MoodChipProps) {
  const theme = useTheme();
  const token = theme.moods[mood];
  const iconName = GLYPH_MAP[mood];

  const backgroundColor = isSelected ? token.fill : theme.colors.surfaceVariant;
  const textColor = isSelected ? token.foreground : theme.colors.onSurface;
  const outlineColor = isSelected ? token.fill : theme.colors.outline;

  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={`${token.label} mood chip${isSelected ? ', selected' : ''}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor,
          borderColor: outlineColor,
          borderRadius: theme.radii.full,
          minHeight: theme.spacing.minTouchTarget,
          paddingHorizontal: theme.spacing.md,
          paddingVertical: theme.spacing.sm,
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      <Ionicons name={iconName} size={18} color={textColor} style={styles.icon} />
      <Text
        style={[
          theme.typography.label,
          {
            color: textColor,
            fontFamily: theme.fonts.uiMedium,
          },
        ]}
      >
        {token.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    marginRight: 8,
  },
  icon: {
    marginRight: 6,
  },
});
