import React, { useMemo } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, useJournalFont } from '@/src/theme';
import { AnimatedNotebookEntrance } from '@/src/animation';
import { PaperSurface } from './PaperSurface';

export interface VideoMemoryCardProps {
  uri: string | null;
  durationSec?: number | null;
  caption?: string | null;
  mediaSource?: 'app_folder' | 'external_gallery' | string;
  onDelete?: () => void;
  editableCaption?: {
    value: string;
    onChangeText: (text: string) => void;
    placeholder?: string;
  };
}

function formatDuration(sec?: number | null): string {
  if (!sec || sec <= 0) return 'Video';
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export const VideoMemoryCard: React.FC<VideoMemoryCardProps> = ({
  uri,
  durationSec,
  caption,
  mediaSource = 'app_folder',
  onDelete,
  editableCaption,
}) => {
  const theme = useTheme();
  const journalFont = useJournalFont();

  const source = useMemo(() => (uri ? { uri } : null), [uri]);
  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
  });

  const originLabel =
    mediaSource === 'external_gallery'
      ? 'Linked from gallery (no copy)'
      : 'Saved in app folder';

  return (
    <AnimatedNotebookEntrance translateY={10}>
      <PaperSurface shadowLevel="polaroid" style={styles.card}>
      <View
        style={[
          styles.videoFrame,
          {
            backgroundColor: theme.colors.surfaceVariant,
            borderColor: theme.colors.outline,
            borderRadius: theme.radii.sm,
          },
        ]}
      >
        {uri ? (
          <VideoView
            testID="video-memory-player"
            style={styles.videoView}
            player={player}
            nativeControls
            contentFit="contain"
          />
        ) : (
          <View style={styles.missingContainer}>
            <Ionicons
              name="videocam-off-outline"
              size={34}
              color={theme.colors.onSurfaceMuted}
            />
            <Text
              style={[
                styles.missingText,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Original video unavailable
            </Text>
          </View>
        )}

        <View
          style={[
            styles.durationBadge,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Ionicons name="videocam" size={13} color={theme.colors.primary} />
          <Text
            style={[
              styles.durationText,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
            ]}
          >
            {formatDuration(durationSec)}
          </Text>
        </View>

        {onDelete && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete video"
            onPress={onDelete}
            style={({ pressed }) => [
              styles.deleteButton,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
                opacity: pressed ? 0.7 : 0.94,
              },
            ]}
          >
            <Ionicons name="trash-outline" size={16} color={theme.colors.danger} />
          </Pressable>
        )}

        {/* Direct caption inside the video frame itself */}
        {(editableCaption || caption) ? (
          <View
            style={[
              styles.insideCaptionOverlay,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.sm,
              },
            ]}
          >
            {editableCaption ? (
              <TextInput
                value={editableCaption.value}
                onChangeText={editableCaption.onChangeText}
                placeholder={editableCaption.placeholder || 'Write a caption inside this video...'}
                placeholderTextColor={theme.colors.onSurfaceMuted}
                maxLength={280}
                style={[
                  styles.insideCaptionInput,
                  {
                    color: journalFont.inkColor,
                    fontFamily: journalFont.fontFamily,
                  },
                ]}
              />
            ) : (
              <Text
                numberOfLines={2}
                style={[
                  styles.captionText,
                  {
                    color: journalFont.inkColor,
                    fontFamily: journalFont.fontFamily,
                  },
                ]}
              >
                {caption}
              </Text>
            )}
          </View>
        ) : null}
      </View>

      <View style={styles.footer}>

        <View style={styles.originRow}>
          <Ionicons
            name={mediaSource === 'external_gallery' ? 'link-outline' : 'folder-outline'}
            size={13}
            color={theme.colors.onSurfaceMuted}
          />
          <Text
            style={[
              styles.originText,
              { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
            ]}
          >
            {originLabel}
          </Text>
        </View>
      </View>
      </PaperSurface>
    </AnimatedNotebookEntrance>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 10,
  },
  videoFrame: {
    position: 'relative',
    width: '100%',
    aspectRatio: 16 / 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  videoView: {
    width: '100%',
    height: '100%',
  },
  missingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
  },
  missingText: {
    fontSize: 13,
  },
  durationBadge: {
    position: 'absolute',
    left: 10,
    top: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: 1,
  },
  durationText: {
    fontSize: 12,
  },
  deleteButton: {
    position: 'absolute',
    right: 10,
    top: 10,
    width: 34,
    height: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insideCaptionOverlay: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    opacity: 0.94,
  },
  insideCaptionInput: {
    fontSize: 16,
    lineHeight: 22,
    paddingVertical: 2,
    includeFontPadding: false,
  },
  footer: {
    paddingTop: 10,
    gap: 4,
  },
  captionText: {
    fontSize: 18,
    lineHeight: 24,
  },
  originRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  originText: {
    fontSize: 12,
  },
});
