import React from 'react';
import { Animated, Pressable, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { useTheme } from '@/src/theme';
import { usePressAnimation } from '@/src/animation';

export interface SecondaryButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  accessibilityLabel?: string;
}

export function SecondaryButton({
  title,
  onPress,
  disabled = false,
  style,
  textStyle,
  accessibilityLabel,
}: SecondaryButtonProps) {
  const theme = useTheme();
  const { animatedStyle, pressHandlers } = usePressAnimation({
    scaleTo: theme.motion.presets.secondaryPress.scaleTo,
    translateY: 0,
    haptic: 'light',
    disabled,
  });

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || title}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        onPressIn={pressHandlers.onPressIn}
        onPressOut={pressHandlers.onPressOut}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor: pressed ? theme.colors.surfaceVariant : theme.colors.surface,
            borderColor: theme.colors.inkOutline,
            borderWidth: 1,
            borderRadius: theme.radii.sm,
            minHeight: theme.spacing.minTouchTarget,
            paddingHorizontal: theme.spacing.xl,
            paddingVertical: theme.spacing.md,
            opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
          },
          style,
        ]}
      >
        <Text
          style={[
            theme.typography.bodyMedium,
            {
              color: theme.colors.onSurface,
              textAlign: 'center',
              fontFamily: theme.fonts.uiSemiBold,
              letterSpacing: 0.2,
            },
            textStyle,
          ]}
        >
          {title}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
});
