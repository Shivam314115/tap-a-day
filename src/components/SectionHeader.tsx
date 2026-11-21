import React from 'react';
import { View, Text, Pressable, StyleSheet, ViewStyle } from 'react-native';
import { useTheme } from '@/src/theme';

export interface SectionHeaderProps {
  title: string;
  actionText?: string;
  onAction?: () => void;
  style?: ViewStyle;
}

export function SectionHeader({ title, actionText, onAction, style }: SectionHeaderProps) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          paddingVertical: theme.spacing.sm,
          marginBottom: theme.spacing.sm,
        },
        style,
      ]}
    >
      <Text
        style={[
          theme.typography.title,
          {
            color: theme.colors.onSurface,
          },
        ]}
      >
        {title}
      </Text>

      {actionText && onAction ? (
        <Pressable
          accessible
          accessibilityRole="button"
          accessibilityLabel={actionText}
          onPress={onAction}
          style={({ pressed }) => ({
            opacity: pressed ? 0.6 : 1,
            paddingVertical: theme.spacing.xs,
            paddingHorizontal: theme.spacing.sm,
          })}
        >
          <Text
            style={[
              theme.typography.label,
              {
                color: theme.colors.primary,
                fontFamily: theme.fonts.uiSemiBold,
              },
            ]}
          >
            {actionText}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
});
