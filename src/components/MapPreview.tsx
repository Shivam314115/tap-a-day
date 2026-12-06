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
        theme.shadows.paper,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.outline,
          borderRadius: theme.radii.sm,
          borderWidth: 1,
        },
        style,
      ]}
    >
      {/* Visual map sketch canvas */}
      <View
        style={[
          styles.mapGraphicContainer,
          {
            backgroundColor: theme.colors.surfaceVariant,
            borderBottomColor: theme.colors.notebook.notebookBlue,
            borderBottomWidth: 1,
          },
        ]}
      >
        <View
          style={[styles.gridLineH1, { backgroundColor: theme.colors.notebook.notebookBlue }]}
        />
        <View
          style={[styles.gridLineH2, { backgroundColor: theme.colors.notebook.notebookBlue }]}
        />
        <View
          style={[styles.gridLineV1, { backgroundColor: theme.colors.notebook.notebookBlue }]}
        />
        <View
          style={[styles.gridLineV2, { backgroundColor: theme.colors.notebook.notebookBlue }]}
        />
        <View
          style={[
            styles.diagonalRoad,
            { backgroundColor: theme.colors.notebook.marginPink },
          ]}
        />

        {/* Center Pin Marker */}
        <View
          style={[
            styles.pinHalo,
            theme.shadows.paper,
            {
              backgroundColor: theme.colors.surface,
              borderRadius: theme.radii.full,
              borderColor: theme.colors.primary,
              borderWidth: 1.5,
            },
          ]}
        >
          <Ionicons
            name="location-sharp"
            size={20}
            color={theme.colors.primary}
          />
        </View>

        {/* Coordinates stamp */}
        {hasCoords && (
          <View
            style={[
              styles.coordsBadge,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.sm,
                borderWidth: 1,
              },
            ]}
          >
            <Text
              style={[
                styles.coordsText,
                {
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: theme.fonts.uiMedium,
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
              {
                color: theme.colors.onSurface,
                fontFamily: theme.fonts.handwrittenNeat,
              },
            ]}
          >
            {placeName}
          </Text>
          <Text
            style={[
              styles.placeSubtitle,
              {
                color: theme.colors.onSurfaceMuted,
                fontFamily: theme.fonts.ui,
              },
            ]}
          >
            {hasCoords ? 'Pinned location stamp' : 'Saved location stamp'}
          </Text>
        </View>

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
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                  borderWidth: 1,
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
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                  borderWidth: 1,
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
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                  borderWidth: 1,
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
    overflow: 'hidden',
    width: '100%',
  },
  mapGraphicContainer: {
    height: 112,
    width: '100%',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  gridLineH1: {
    position: 'absolute',
    top: '32%',
    left: 0,
    right: 0,
    height: 1,
  },
  gridLineH2: {
    position: 'absolute',
    top: '68%',
    left: 0,
    right: 0,
    height: 1,
  },
  gridLineV1: {
    position: 'absolute',
    left: '28%',
    top: 0,
    bottom: 0,
    width: 1,
  },
  gridLineV2: {
    position: 'absolute',
    left: '72%',
    top: 0,
    bottom: 0,
    width: 1,
  },
  diagonalRoad: {
    position: 'absolute',
    width: '140%',
    height: 2,
    opacity: 0.45,
    transform: [{ rotate: '-14deg' }],
  },
  pinHalo: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coordsBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  coordsText: {
    fontSize: 11,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    gap: 12,
  },
  textContainer: {
    flex: 1,
  },
  placeTitle: {
    fontSize: 19,
    lineHeight: 24,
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
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
