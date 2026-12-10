import React from 'react';
import { Animated, Pressable, Text, View, StyleSheet, Image, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, useJournalFont, MoodType } from '@/src/theme';
import { usePressAnimation } from '@/src/animation';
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
  const journalFont = useJournalFont();
  const { animatedStyle, pressHandlers } = usePressAnimation({
    scaleTo: theme.motion.presets.paperLift.scaleTo,
    translateY: theme.motion.presets.paperLift.translateY,
    haptic: 'light',
    disabled: !onPress,
  });

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Memory on ${date}${title ? `: ${title}` : ''}${
          placeName ? ` in ${placeName}` : ''
        }`}
        onPress={onPress}
        onPressIn={pressHandlers.onPressIn}
        onPressOut={pressHandlers.onPressOut}
        style={({ pressed }) => [
          styles.card,
          photoUrl ? theme.shadows.polaroid : theme.shadows.paper,
          {
            backgroundColor: photoUrl
              ? theme.colors.notebook.polaroidFrame
              : theme.colors.surface,
            borderColor: theme.colors.outline,
            borderWidth: 1,
            borderRadius: theme.radii.sm,
            padding: photoUrl ? 10 : 0,
            marginBottom: theme.spacing.lg,
            opacity: pressed ? 0.92 : 1,
          },
          style,
        ]}
      >
      {photoUrl ? (
        /* Scrapbook Polaroid Print Entry */
        <View style={styles.polaroidContainer}>
          {/* Subtle top washi tape */}
          <View
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={[
              styles.washiTape,
              {
                backgroundColor: theme.colors.notebook.tapePeach,
                borderColor: theme.colors.outline,
              },
            ]}
          />

          <View
            style={[
              styles.imageFrame,
              {
                borderColor: theme.colors.outline,
                backgroundColor: theme.colors.surfaceVariant,
              },
            ]}
          >
            <Image
              source={{ uri: photoUrl }}
              style={styles.coverImage}
              resizeMode="cover"
            />
          </View>

          <View style={styles.polaroidFooter}>
            <View style={styles.headerRow}>
              <Text
                style={[
                  styles.dateTag,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: theme.fonts.uiMedium,
                  },
                ]}
              >
                {date}
              </Text>
              {mood && <MoodBadge mood={mood} size="sm" />}
            </View>

            {title ? (
              <Text
                numberOfLines={2}
                style={[
                  styles.titleText,
                  {
                    color: theme.colors.onSurface,
                    fontFamily: journalFont.fontFamily,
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
                    styles.placeText,
                    {
                      color: theme.colors.primary,
                      fontFamily: theme.fonts.uiMedium,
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
                  styles.bodyPreviewText,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: journalFont.fontFamily,
                  },
                ]}
              >
                {bodyPreview}
              </Text>
            ) : null}
          </View>
        </View>
      ) : (
        /* Ruled Notebook Paper Entry */
        <View style={styles.noteEntryRow}>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={[
              styles.marginLine,
              { backgroundColor: theme.colors.notebook.marginPink },
            ]}
          />
          <View style={styles.noteInner}>
            <View
              style={[
                styles.headerRow,
                styles.noteHeaderRule,
                { borderBottomColor: theme.colors.notebook.notebookBlue },
              ]}
            >
              <Text
                style={[
                  styles.dateTag,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: theme.fonts.uiMedium,
                  },
                ]}
              >
                {date}
              </Text>
              {mood && <MoodBadge mood={mood} size="sm" />}
            </View>

            {title ? (
              <Text
                numberOfLines={1}
                style={[
                  styles.titleText,
                  {
                    color: theme.colors.onSurface,
                    fontFamily: journalFont.fontFamily,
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
                    styles.placeText,
                    {
                      color: theme.colors.primary,
                      fontFamily: theme.fonts.uiMedium,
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
                  styles.bodyPreviewText,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: journalFont.fontFamily,
                  },
                ]}
              >
                {bodyPreview}
              </Text>
            ) : null}
          </View>
        </View>
      )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    position: 'relative',
    overflow: 'visible',
  },
  polaroidContainer: {
    width: '100%',
    position: 'relative',
  },
  washiTape: {
    position: 'absolute',
    top: -16,
    alignSelf: 'center',
    width: 52,
    height: 14,
    opacity: 0.85,
    borderWidth: 0.5,
    transform: [{ rotate: '-1deg' }],
    zIndex: 2,
  },
  imageFrame: {
    width: '100%',
    aspectRatio: 16 / 10,
    overflow: 'hidden',
    borderWidth: 0.5,
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  polaroidFooter: {
    paddingTop: 10,
    paddingBottom: 4,
    paddingHorizontal: 4,
  },
  noteEntryRow: {
    flexDirection: 'row',
    width: '100%',
  },
  marginLine: {
    width: 3,
    marginLeft: 18,
  },
  noteInner: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  noteHeaderRule: {
    borderBottomWidth: 1,
    paddingBottom: 6,
  },
  dateTag: {
    fontSize: 14,
    lineHeight: 18,
  },
  titleText: {
    fontSize: 20,
    lineHeight: 26,
    marginBottom: 4,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  placeIcon: {
    marginRight: 4,
  },
  placeText: {
    fontSize: 12,
  },
  bodyPreviewText: {
    fontSize: 16,
    lineHeight: 24,
  },
});
