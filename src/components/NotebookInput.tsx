import React from 'react';
import { TextInput, TextInputProps, StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from '@/src/theme';

export interface NotebookInputProps extends TextInputProps {
  variant?: 'underlined' | 'boxed';
  containerStyle?: ViewStyle;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
}

export function NotebookInput({
  variant = 'boxed',
  containerStyle,
  leftIcon,
  rightElement,
  style,
  ...rest
}: NotebookInputProps) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.container,
        variant === 'underlined'
          ? {
              borderBottomWidth: 1.5,
              borderBottomColor: theme.colors.inkOutline,
              backgroundColor: 'transparent',
              paddingHorizontal: theme.spacing.xs,
            }
          : {
              borderWidth: 1,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.sm,
              backgroundColor: theme.colors.surface,
              paddingHorizontal: theme.spacing.md,
            },
        containerStyle,
      ]}
    >
      {leftIcon ? <View style={styles.leftIcon}>{leftIcon}</View> : null}
      <TextInput
        placeholderTextColor={theme.colors.onSurfaceMuted}
        style={[
          styles.input,
          {
            color: theme.colors.onSurface,
            fontFamily: theme.fonts.ui,
          },
          style,
        ]}
        {...rest}
      />
      {rightElement ? <View style={styles.rightElement}>{rightElement}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  leftIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 10,
  },
  rightElement: {
    marginLeft: 8,
  },
});
