import React from 'react';
import { Animated, Pressable, Text, StyleSheet, ViewStyle, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, MoodType } from '@/src/theme';
import { usePressAnimation, useStampAnimation } from '@/src/animation';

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
  const { animatedStyle: pressStyle, pressHandlers } = usePressAnimation({
    scaleTo: 0.95,
    translateY: 1,
    haptic: 'selection',
  });
  const stampStyle = useStampAnimation(isSelected, { fromScale: 0.88 });

  // Unselected: compact & matches notebook paper background color
  // Selected: enlarges to full size and illuminates with the mood color
  const backgroundColor = isSelected ? token.fill : theme.colors.background;
  const textColor = isSelected ? token.foreground : theme.colors.onSurfaceMuted;
  const outlineColor = isSelected ? theme.colors.inkOutline : theme.colors.outline;

  return (
    <Animated.View style={pressStyle}>
      <Animated.View style={stampStyle}>
        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityState={{ selected: isSelected }}
          accessibilityLabel={`${token.label} mood chip${isSelected ? ', selected' : ''}`}
          onPress={onPress}
          onPressIn={pressHandlers.onPressIn}
          onPressOut={pressHandlers.onPressOut}
          hitSlop={isSelected ? undefined : { top: 6, bottom: 6, left: 2, right: 2 }}
          style={({ pressed }) => [
            styles.chip,
            isSelected ? theme.shadows.paper : undefined,
            {
              backgroundColor,
              borderColor: outlineColor,
              borderWidth: isSelected ? 1.5 : 1,
              borderRadius: theme.radii.full,
              minHeight: isSelected ? theme.spacing.minTouchTarget : 34,
              paddingHorizontal: isSelected ? theme.spacing.md : 10,
              paddingVertical: isSelected ? theme.spacing.sm : 5,
              opacity: pressed ? 0.86 : 1,
            },
            style,
          ]}
        >
          {!isSelected && (
            <View
              style={[
                styles.colorMark,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.full,
                },
              ]}
            />
          )}
          <Ionicons
            name={iconName}
            size={isSelected ? 18 : 14}
            color={textColor}
            style={styles.icon}
          />
          <Text
            style={[
              styles.labelText,
              {
                color: textColor,
                fontFamily: isSelected ? theme.fonts.uiSemiBold : theme.fonts.uiMedium,
                fontSize: isSelected ? 14 : 12,
                lineHeight: isSelected ? 18 : 16,
              },
            ]}
          >
            {token.label}
          </Text>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    alignSelf: 'center',
  },
  colorMark: {
    width: 6,
    height: 6,
    borderWidth: 0.75,
    marginRight: 5,
  },
  icon: {
    marginRight: 5,
  },
  labelText: {
    includeFontPadding: false,
  },
});
