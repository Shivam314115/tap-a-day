import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Linking,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';

export interface MapPreviewProps {
  placeName: string;
  latitude?: number | null;
  longitude?: number | null;
  onEdit?: () => void;
  onRemove?: () => void;
  style?: ViewStyle;
}

export function MapPreview({
  placeName,
  latitude,
  longitude,
  onEdit,
  onRemove,
  style,
}: MapPreviewProps) {
  const theme = useTheme();

  const hasCoords =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    !isNaN(latitude) &&
    !isNaN(longitude);

  const handleOpenMaps = async () => {
    if (!hasCoords) return;
    const url = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      }
    } catch {
      // Graceful fallback
    }
  };

  return (
    <View
      accessible
      accessibilityRole="summary"
      accessibilityLabel={`Location: ${placeName}${
        hasCoords ? ` (${latitude?.toFixed(4)}, ${longitude?.toFixed(4)})` : ''
      }`}
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.surfaceVariant,
          borderColor: theme.colors.outline,
          borderRadius: theme.radii.md,
        },
        style,
      ]}
    >
      {/* Visual map preview header canvas */}
      <View
        style={[
          styles.mapGraphicContainer,
          {
            backgroundColor: theme.colors.surface,
            borderTopLeftRadius: theme.radii.md,
            borderTopRightRadius: theme.radii.md,
            borderBottomColor: theme.colors.outline,
          },
        ]}
      >
        {/* Stylized street lines / grid */}
        <View
          style={[styles.gridLineH1, { backgroundColor: theme.colors.outline }]}
        />
        <View
          style={[styles.gridLineH2, { backgroundColor: theme.colors.outline }]}
        />
        <View
          style={[styles.gridLineV1, { backgroundColor: theme.colors.outline }]}
        />
        <View
          style={[styles.gridLineV2, { backgroundColor: theme.colors.outline }]}
        />
        <View
          style={[
            styles.diagonalRoad,
            { backgroundColor: theme.colors.outline },
          ]}
        />

        {/* Center Pin Marker */}
        <View
          style={[
            styles.pinHalo,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderRadius: theme.radii.full,
              borderColor: theme.colors.primary,
            },
          ]}
        >
          <Ionicons
            name="location-sharp"
            size={22}
            color={theme.colors.primary}
          />
        </View>

        {/* Coordinates chip */}
        {hasCoords && (
          <View
            style={[
              styles.coordsBadge,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Text
              style={[
                styles.coordsText,
                {
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: 'Inter_500Medium',
                },
              ]}
            >
              {latitude?.toFixed(4)}, {longitude?.toFixed(4)}
            </Text>
          </View>
        )}
      </View>

      {/* Place details and actions */}
      <View style={styles.contentRow}>
        <View style={styles.textContainer}>
          <Text
            numberOfLines={2}
            style={[
              styles.placeTitle,
              { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
            ]}
          >
            {placeName}
          </Text>
          {hasCoords ? (
            <Text
              style={[
                styles.placeSubtitle,
                {
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: 'Inter_400Regular',
                },
              ]}
            >
              Pinned on map
            </Text>
          ) : (
            <Text
              style={[
                styles.placeSubtitle,
                {
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: 'Inter_400Regular',
                },
              ]}
            >
              Saved location
            </Text>
          )}
        </View>

        {/* Action buttons */}
        <View style={styles.actionsContainer}>
          {hasCoords && (
            <Pressable
              accessible
              accessibilityRole="button"
              accessibilityLabel="Open in Maps"
              onPress={handleOpenMaps}
              style={({ pressed }) => [
                styles.actionButton,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.full,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Ionicons
                name="navigate-outline"
                size={16}
                color={theme.colors.primary}
              />
            </Pressable>
          )}

          {onEdit && (
            <Pressable
              accessible
              accessibilityRole="button"
              accessibilityLabel="Edit Place"
              onPress={onEdit}
              style={({ pressed }) => [
                styles.actionButton,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.full,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Ionicons
                name="pencil-outline"
                size={16}
                color={theme.colors.onSurface}
              />
            </Pressable>
          )}

          {onRemove && (
            <Pressable
              accessible
              accessibilityRole="button"
              accessibilityLabel="Remove Place"
              onPress={onRemove}
              style={({ pressed }) => [
                styles.actionButton,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.full,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Ionicons
                name="trash-outline"
                size={16}
                color={theme.colors.danger}
              />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  mapGraphicContainer: {
    height: 96,
    position: 'relative',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
  },
  gridLineH1: {
    position: 'absolute',
    top: 28,
    left: 0,
    right: 0,
    height: 1,
    opacity: 0.35,
  },
  gridLineH2: {
    position: 'absolute',
    bottom: 28,
    left: 0,
    right: 0,
    height: 1,
    opacity: 0.35,
  },
  gridLineV1: {
    position: 'absolute',
    left: '30%',
    top: 0,
    bottom: 0,
    width: 1,
    opacity: 0.35,
  },
  gridLineV2: {
    position: 'absolute',
    right: '30%',
    top: 0,
    bottom: 0,
    width: 1,
    opacity: 0.35,
  },
  diagonalRoad: {
    position: 'absolute',
    left: -20,
    right: -20,
    top: '45%',
    height: 6,
    opacity: 0.25,
    transform: [{ rotate: '-12deg' }],
  },
  pinHalo: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  coordsBadge: {
    position: 'absolute',
    bottom: 6,
    right: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
  },
  coordsText: {
    fontSize: 10,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    gap: 8,
  },
  textContainer: {
    flex: 1,
  },
  placeTitle: {
    fontSize: 15,
  },
  placeSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  actionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
