import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { AnimatedDoodleCharacter, AnimatedNotebookEntrance } from '@/src/animation';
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
        theme.shadows.paper,
        {
          padding: theme.spacing.xl,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: theme.colors.outline,
          borderRadius: theme.radii.sm,
          backgroundColor: theme.colors.surface,
        },
        style,
      ]}
    >
      <AnimatedDoodleCharacter>
        <View
          style={[
            styles.iconSeal,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Ionicons
            name={icon}
            size={26}
            color={theme.colors.notebook.violet}
          />
        </View>
      </AnimatedDoodleCharacter>
      <AnimatedNotebookEntrance translateY={8}>
        <Text
          style={[
            styles.message,
            {
              color: theme.colors.onSurfaceMuted,
              fontFamily: theme.fonts.uiMedium,
              marginBottom: actionTitle ? theme.spacing.lg : 0,
            },
          ]}
        >
          {message}
        </Text>
      </AnimatedNotebookEntrance>
      {actionTitle && onAction ? (
        <PrimaryButton title={actionTitle} onPress={onAction} style={styles.actionButton} />
      ) : null}
    </View>
  );
}

export const HandwrittenEmptyState = EmptyState;

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  iconSeal: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    marginBottom: 14,
  },
  message: {
    textAlign: 'center',
    fontSize: 18,
    lineHeight: 26,
  },
  actionButton: {
    maxWidth: 240,
  },
});
