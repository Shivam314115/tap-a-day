import React from 'react';
import {
  Animated,
  Pressable,
  Text,
  StyleSheet,
  ViewStyle,
  TextStyle,
  ActivityIndicator,
} from 'react-native';
import { useTheme } from '@/src/theme';
import { usePressAnimation } from '@/src/animation';

export interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  accessibilityLabel?: string;
}

export function PrimaryButton({
  title,
  onPress,
  disabled = false,
  loading = false,
  style,
  textStyle,
  accessibilityLabel,
}: PrimaryButtonProps) {
  const theme = useTheme();

  const { animatedStyle, pressHandlers } = usePressAnimation({
    scaleTo: theme.motion.presets.paperPress.scaleTo,
    translateY: theme.motion.presets.paperPress.translateY,
    haptic: 'light',
    disabled: disabled || loading,
  });

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || title}
        accessibilityState={{ disabled: disabled || loading }}
        disabled={disabled || loading}
        onPress={onPress}
        onPressIn={pressHandlers.onPressIn}
        onPressOut={pressHandlers.onPressOut}
        style={({ pressed }) => [
          styles.button,
          pressed ? theme.shadows.none : theme.shadows.paper,
          {
            backgroundColor: theme.colors.primary,
            borderColor: theme.colors.inkOutline,
            borderWidth: 1,
            borderRadius: theme.radii.sm,
            minHeight: theme.spacing.minTouchTarget,
            paddingHorizontal: theme.spacing.xl,
            paddingVertical: theme.spacing.md,
            opacity: disabled ? 0.45 : pressed ? 0.92 : 1,
          },
          style,
        ]}
      >
      {loading ? (
        <ActivityIndicator color={theme.colors.onPrimary} />
      ) : (
        <Text
          style={[
            theme.typography.bodyMedium,
            {
              color: theme.colors.onPrimary,
              textAlign: 'center',
              fontFamily: theme.fonts.uiBold,
              letterSpacing: 0.3,
            },
            textStyle,
          ]}
        >
          {title}
        </Text>
      )}
      </Pressable>
    </Animated.View>
  );
}

export const InkButton = PrimaryButton;

const styles = StyleSheet.create({
  button: {
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
});
