import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { PrimaryButton } from './PrimaryButton';

export interface EmptyStateProps {
  icon?: keyof typeof Ionicons.glyphMap;
  message: string;
  actionTitle?: string;
  onAction?: () => void;
  style?: ViewStyle;
}

export function EmptyState({
  icon = 'book-outline',
  message,
  actionTitle,
  onAction,
  style,
}: EmptyStateProps) {
  const theme = useTheme();

  return (
    <View
      accessible
      accessibilityRole="text"
      style={[
        styles.container,
        {
          padding: theme.spacing.xl,
        },
        style,
      ]}
    >
      <Ionicons
        name={icon}
        size={36}
        color={theme.colors.onSurfaceMuted}
        style={{ marginBottom: theme.spacing.md }}
      />
      <Text
        style={[
          theme.typography.body,
          styles.message,
          {
            color: theme.colors.onSurfaceMuted,
            marginBottom: actionTitle ? theme.spacing.lg : 0,
          },
        ]}
      >
        {message}
      </Text>
      {actionTitle && onAction ? (
        <PrimaryButton title={actionTitle} onPress={onAction} style={styles.actionButton} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  message: {
    textAlign: 'center',
  },
  actionButton: {
    maxWidth: 240,
  },
});
