import React from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { AppBottomSheet } from './AppBottomSheet';

export type AddOptionType = 'write' | 'photo' | 'voice' | 'place';

export interface AddSheetProps {
  visible: boolean;
  onClose: () => void;
  onSelectOption: (option: AddOptionType) => void;
}

interface TileItem {
  id: AddOptionType;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  disabled?: boolean;
}

const ACTIVE_TILES: TileItem[] = [
  {
    id: 'write',
    icon: 'create-outline',
    title: 'Write',
    subtitle: "Thoughts, reflection, and today's mood",
  },
  {
    id: 'photo',
    icon: 'image-outline',
    title: 'Photo',
    subtitle: 'Snap a picture or pick from gallery',
  },
  {
    id: 'voice',
    icon: 'mic-outline',
    title: 'Voice note',
    subtitle: 'Speak and record up to 3 minutes',
  },
  {
    id: 'place',
    icon: 'location-outline',
    title: 'Place',
    subtitle: 'Pin a meaningful location',
  },
];

export const AddSheet: React.FC<AddSheetProps> = ({
  visible,
  onClose,
  onSelectOption,
}) => {
  const theme = useTheme();

  return (
    <AppBottomSheet visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <Text
          style={[
            styles.title,
            { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
          ]}
        >
          Capture a Memory
        </Text>
        <Text style={[styles.subtitle, { color: theme.colors.onSurfaceMuted }]}>
          Choose how you want to capture this day
        </Text>
      </View>

      <View style={styles.tileList}>
        {ACTIVE_TILES.map((tile) => (
          <Pressable
            key={tile.id}
            accessibilityRole="button"
            accessibilityLabel={`${tile.title}: ${tile.subtitle}`}
            style={({ pressed }) => [
              styles.tile,
              {
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
            onPress={() => {
              onClose();
              onSelectOption(tile.id);
            }}
          >
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: theme.colors.primary, borderRadius: theme.radii.full },
              ]}
            >
              <Ionicons name={tile.icon} size={22} color={theme.colors.onPrimary} />
            </View>
            <View style={styles.tileTextContainer}>
              <Text
                style={[
                  styles.tileTitle,
                  { color: theme.colors.onSurface, fontFamily: 'Inter_600SemiBold' },
                ]}
              >
                {tile.title}
              </Text>
              <Text
                style={[
                  styles.tileSubtitle,
                  { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
                ]}
              >
                {tile.subtitle}
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={theme.colors.onSurfaceMuted}
            />
          </Pressable>
        ))}

        {/* Video and Tag tiles hidden or disabled with clear status and no dead ends */}
        <View
          style={[
            styles.tile,
            styles.disabledTile,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.md,
              opacity: 0.45,
            },
          ]}
          accessibilityRole="none"
          accessibilityLabel="Video coming in V3"
        >
          <View
            style={[
              styles.iconContainer,
              {
                backgroundColor: theme.colors.surfaceVariant,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Ionicons
              name="videocam-outline"
              size={22}
              color={theme.colors.onSurfaceMuted}
            />
          </View>
          <View style={styles.tileTextContainer}>
            <Text
              style={[
                styles.tileTitle,
                { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_600SemiBold' },
              ]}
            >
              Video
            </Text>
            <Text
              style={[
                styles.tileSubtitle,
                { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
              ]}
            >
              Coming in V3
            </Text>
          </View>
        </View>
      </View>
    </AppBottomSheet>
  );
};

const styles = StyleSheet.create({
  header: {
    marginBottom: 16,
    marginTop: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 14,
    marginTop: 4,
  },
  tileList: {
    gap: 10,
    marginBottom: 16,
  },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
  },
  disabledTile: {
    borderStyle: 'dashed',
  },
  iconContainer: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  tileTextContainer: {
    flex: 1,
  },
  tileTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  tileSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
});
