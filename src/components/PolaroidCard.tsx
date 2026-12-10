import React from 'react';
import { Animated, View, Text, Image, StyleSheet, ViewStyle, Pressable } from 'react-native';
import { useTheme, useJournalFont } from '@/src/theme';
import { AnimatedNotebookEntrance, usePressAnimation } from '@/src/animation';

export interface PolaroidCardProps {
  imageUri?: string | null;
  caption?: string | null;
  dateLabel?: string;
  withTape?: boolean;
  tiltDeg?: number;
  aspectRatio?: number;
  onPress?: () => void;
  accessibilityLabel?: string;
  overlayTopRight?: React.ReactNode;
  overlayCenter?: React.ReactNode;
  placeholder?: React.ReactNode;
  style?: ViewStyle;
}

export function PolaroidCard({
  imageUri,
  caption,
  dateLabel,
  withTape = true,
  tiltDeg = 0,
  aspectRatio = 4 / 3,
  onPress,
  accessibilityLabel,
  overlayTopRight,
  overlayCenter,
  placeholder,
  style,
}: PolaroidCardProps) {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const { animatedStyle: pressStyle, pressHandlers } = usePressAnimation({
    scaleTo: 0.985,
    translateY: -1,
    haptic: 'light',
    disabled: !onPress,
  });

  const imageContent = (
    <View
      style={[
        styles.photoFrame,
        {
          aspectRatio,
          backgroundColor: theme.colors.surfaceVariant,
          borderColor: theme.colors.outline,
        },
      ]}
    >
      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          style={styles.photo}
          resizeMode="cover"
        />
      ) : (
        placeholder || <View style={styles.photo} />
      )}
      {overlayCenter}
      {overlayTopRight}
    </View>
  );

  return (
    <AnimatedNotebookEntrance translateY={10}>
      <Animated.View style={pressStyle}>
        <View
          style={[
            styles.polaroid,
            {
              backgroundColor: theme.colors.notebook.polaroidFrame,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.sm,
              transform: tiltDeg !== 0 ? [{ rotate: `${tiltDeg}deg` }] : undefined,
            },
            theme.shadows.polaroid,
            style,
          ]}
        >
          {withTape && (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no"
              style={[
                styles.tapeStrip,
                {
                  backgroundColor: theme.colors.notebook.tapePeach,
                  borderColor: theme.colors.outline,
                },
              ]}
            />
          )}

          {onPress ? (
            <Pressable
              accessible
              accessibilityRole="button"
              accessibilityLabel={accessibilityLabel || caption || 'View photo'}
              onPress={onPress}
              onPressIn={pressHandlers.onPressIn}
              onPressOut={pressHandlers.onPressOut}
              style={({ pressed }) => [{ opacity: pressed ? 0.92 : 1 }]}
            >
              {imageContent}
            </Pressable>
          ) : (
            imageContent
          )}

          {(caption || dateLabel) && (
            <View style={styles.captionFooter}>
              {caption ? (
                <Text
                  style={[
                    styles.captionText,
                    {
                      color: theme.colors.onSurface,
                      fontFamily: journalFont.fontFamily,
                    },
                  ]}
                >
                  {caption}
                </Text>
              ) : null}
              {dateLabel ? (
                <Text
                  style={[
                    styles.dateText,
                    {
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: theme.fonts.uiMedium,
                    },
                  ]}
                >
                  {dateLabel}
                </Text>
              ) : null}
            </View>
          )}
        </View>
      </Animated.View>
    </AnimatedNotebookEntrance>
  );
}

const styles = StyleSheet.create({
  polaroid: {
    borderWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 10,
    paddingBottom: 14,
    position: 'relative',
    overflow: 'visible',
  },
  tapeStrip: {
    position: 'absolute',
    top: -8,
    alignSelf: 'center',
    width: 54,
    height: 15,
    opacity: 0.85,
    borderWidth: 0.5,
    transform: [{ rotate: '1.2deg' }],
    zIndex: 3,
  },
  photoFrame: {
    width: '100%',
    borderWidth: 0.5,
    overflow: 'hidden',
    position: 'relative',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  captionFooter: {
    paddingTop: 10,
    paddingHorizontal: 2,
    gap: 2,
  },
  captionText: {
    fontSize: 16,
    lineHeight: 22,
  },
  dateText: {
    fontSize: 13,
    lineHeight: 18,
  },
});
