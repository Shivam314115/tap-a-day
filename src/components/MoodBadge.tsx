import React from 'react';
import { View, Text, StyleSheet, Pressable, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, MoodType } from '@/src/theme';

export interface MoodBadgeProps {
  mood: MoodType;
  size?: 'sm' | 'md';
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

export function MoodBadge({
  mood,
  size = 'sm',
  onPress,
  style,
}: MoodBadgeProps) {
  const theme = useTheme();
  const token = theme.moods[mood];
  const iconName = GLYPH_MAP[mood] || 'happy-outline';

  const isSmall = size === 'sm';
  const iconSize = isSmall ? 12 : 15;

  const content = (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: token.fill,
          borderRadius: theme.radii.full,
          borderWidth: 1,
          borderColor: theme.colors.inkOutline,
          paddingHorizontal: isSmall ? theme.spacing.sm : theme.spacing.md,
          paddingVertical: isSmall ? 3 : 5,
        },
        style,
      ]}
    >
      <Ionicons
        name={iconName}
        size={iconSize}
        color={token.foreground}
        style={styles.icon}
      />
      <Text
        style={[
          theme.typography.label,
          {
            color: token.foreground,
            fontFamily: theme.fonts.uiMedium,
            fontSize: isSmall ? 11 : 13,
            lineHeight: isSmall ? 14 : 18,
            includeFontPadding: false,
          },
        ]}
      >
        {token.label}
      </Text>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${token.label} mood`}
        onPress={onPress}
        style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1 }]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${token.label} mood`}
    >
      {content}
    </View>
  );
}

export const MoodStamp = MoodBadge;

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  icon: {
    marginRight: 4,
  },
});
