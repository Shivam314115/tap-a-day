import React from 'react';
import { Pressable, Text, View, StyleSheet, Image, ViewStyle } from 'react-native';
import { useTheme, MoodType } from '@/src/theme';
import { MoodDot } from './MoodDot';

export interface MemoryCardProps {
  id: string;
  date: string;
  title?: string;
  bodyPreview?: string;
  mood?: MoodType;
  photoUrl?: string;
  onPress?: () => void;
  style?: ViewStyle;
}

export function MemoryCard({
  date,
  title,
  bodyPreview,
  mood,
  photoUrl,
  onPress,
  style,
}: MemoryCardProps) {
  const theme = useTheme();

  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={`Memory on ${date}${title ? `: ${title}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.outline,
          borderRadius: theme.radii.md,
          padding: theme.spacing.md,
          marginBottom: theme.spacing.md,
          opacity: pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {photoUrl && (
        <Image
          source={{ uri: photoUrl }}
          style={[
            styles.coverImage,
            {
              borderRadius: theme.radii.sm,
              marginBottom: theme.spacing.sm,
            },
          ]}
          resizeMode="cover"
        />
      )}

      <View style={styles.headerRow}>
        <Text style={[theme.typography.label, { color: theme.colors.onSurfaceMuted }]}>
          {date}
        </Text>
        {mood && <MoodDot mood={mood} size={10} />}
      </View>

      {title ? (
        <Text
          numberOfLines={1}
          style={[
            theme.typography.title,
            {
              color: theme.colors.onSurface,
              marginTop: theme.spacing.xs,
              marginBottom: theme.spacing.xs,
            },
          ]}
        >
          {title}
        </Text>
      ) : null}

      {bodyPreview ? (
        <Text
          numberOfLines={2}
          style={[
            theme.typography.body,
            {
              color: theme.colors.onSurfaceMuted,
              marginTop: theme.spacing.xs,
            },
          ]}
        >
          {bodyPreview}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    width: '100%',
  },
  coverImage: {
    width: '100%',
    height: 140,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
