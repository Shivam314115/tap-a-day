import React from 'react';
import { Pressable, Text, View, StyleSheet, Image, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, MoodType } from '@/src/theme';
import { MoodBadge } from './MoodBadge';

export interface MemoryCardProps {
  id: string;
  date: string;
  title?: string;
  bodyPreview?: string;
  mood?: MoodType;
  placeName?: string | null;
  photoUrl?: string;
  onPress?: () => void;
  style?: ViewStyle;
}

export function MemoryCard({
  date,
  title,
  bodyPreview,
  mood,
  placeName,
  photoUrl,
  onPress,
  style,
}: MemoryCardProps) {
  const theme = useTheme();

  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={`Memory on ${date}${title ? `: ${title}` : ''}${
        placeName ? ` in ${placeName}` : ''
      }`}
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
        {mood && <MoodBadge mood={mood} size="sm" />}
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

      {placeName ? (
        <View style={styles.placeRow}>
          <Ionicons
            name="location-outline"
            size={13}
            color={theme.colors.primary}
            style={styles.placeIcon}
          />
          <Text
            numberOfLines={1}
            style={[
              theme.typography.label,
              {
                color: theme.colors.onSurfaceMuted,
                fontFamily: 'Inter_500Medium',
                fontSize: 12,
              },
            ]}
          >
            {placeName}
          </Text>
        </View>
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
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 4,
  },
  placeIcon: {
    marginRight: 4,
  },
});
