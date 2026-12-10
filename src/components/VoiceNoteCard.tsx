import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, Pressable, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, useJournalFont } from '@/src/theme';
import { WaveformVisualizer } from './WaveformVisualizer';
import { audio, IAudioPlaybackStatus } from '@/src/platform/audio';

export interface VoiceNoteCardProps {
  uri: string;
  durationSec: number;
  caption?: string | null;
  uploadStatus?: 'local' | 'pending' | 'uploading' | 'synced' | 'failed';
  onRetryUpload?: () => void;
  onDelete?: () => void;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export const VoiceNoteCard: React.FC<VoiceNoteCardProps> = ({
  uri,
  durationSec,
  caption,
  uploadStatus = 'synced',
  onRetryUpload,
  onDelete,
}) => {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentPosition, setCurrentPosition] = useState(0);
  const [totalDuration, setTotalDuration] = useState(durationSec);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      void audio.stopAsync();
    };
  }, []);

  const handleTogglePlay = async () => {
    if (isPlaying) {
      await audio.pauseAsync();
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      await audio.playAsync(uri, (status: IAudioPlaybackStatus) => {
        if (!isMountedRef.current) return;
        setIsPlaying(status.isPlaying);
        setCurrentPosition(status.currentTimeSec);
        if (status.durationSec && status.durationSec > 0) {
          setTotalDuration(status.durationSec);
        }
        if (status.didJustFinish) {
          setIsPlaying(false);
          setCurrentPosition(0);
        }
      });
    }
  };

  const handleSeek = async (ratio: number) => {
    const targetSeconds = Math.max(0, ratio * totalDuration);
    setCurrentPosition(targetSeconds);
    if (audio.seekToAsync) {
      await audio.seekToAsync(targetSeconds);
    }
  };

  const progressRatio =
    totalDuration > 0 ? Math.min(1, currentPosition / totalDuration) : 0;

  const isUploading = uploadStatus === 'uploading';
  const isFailed = uploadStatus === 'failed';

  return (
    <View
      style={[
        styles.card,
        theme.shadows.paper,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.outline,
          borderRadius: theme.radii.sm,
          borderWidth: 1,
        },
      ]}
    >
      {/* Cassette-inspired subtle top strip */}
      <View
        style={[
          styles.cassetteHeader,
          { borderBottomColor: theme.colors.notebook.notebookBlue },
        ]}
      >
        <View style={styles.reelRow}>
          <View
            style={[
              styles.reelDot,
              {
                borderColor: theme.colors.notebook.violet,
                backgroundColor: isPlaying
                  ? theme.colors.notebook.marginPink
                  : 'transparent',
              },
            ]}
          />
          <Text
            style={[
              styles.tapeLabel,
              {
                color: theme.colors.onSurfaceMuted,
                fontFamily: theme.fonts.uiMedium,
              },
            ]}
          >
            VOICE MEMO
          </Text>
        </View>

        {onDelete && (
          <Pressable
            accessible
            accessibilityRole="button"
            accessibilityLabel="Delete voice note"
            onPress={onDelete}
            style={({ pressed }) => [
              styles.deleteButton,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Ionicons
              name="trash-outline"
              size={17}
              color={theme.colors.danger}
            />
          </Pressable>
        )}
      </View>

      <View style={styles.audioRow}>
        {/* Circular Play/Pause Button */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pause Voice Note' : 'Play Voice Note'}
          style={({ pressed }) => [
            styles.playButton,
            theme.shadows.paper,
            {
              backgroundColor: theme.colors.primary,
              borderColor: theme.colors.inkOutline,
              borderRadius: theme.radii.full,
              borderWidth: 1,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          onPress={handleTogglePlay}
        >
          <Ionicons
            name={isPlaying ? 'pause' : 'play'}
            size={20}
            color={theme.colors.onPrimary}
            style={isPlaying ? undefined : styles.playIconOffset}
          />
        </Pressable>

        {/* Violet Waveform & Time */}
        <View style={styles.trackContainer}>
          <WaveformVisualizer
            mode="playback"
            progress={progressRatio}
            isActive={isPlaying}
            onSeek={handleSeek}
            barCount={24}
            height={36}
          />

          <View style={styles.timeRow}>
            <Text
              style={[
                styles.timeText,
                {
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: theme.fonts.uiMedium,
                },
              ]}
            >
              {formatDuration(currentPosition)}
            </Text>
            <Text
              style={[
                styles.timeText,
                {
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: theme.fonts.uiMedium,
                },
              ]}
            >
              {formatDuration(totalDuration)}
            </Text>
          </View>
        </View>
      </View>

      {/* Handwritten Caption if provided */}
      {caption && (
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
      )}

      {/* Uploading Status Overlay */}
      {isUploading && (
        <View
          style={[
            styles.statusRow,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.sm,
            },
          ]}
        >
          <ActivityIndicator size="small" color={theme.colors.primary} />
          <Text
            style={[
              styles.statusText,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
            ]}
          >
            Uploading voice note...
          </Text>
        </View>
      )}

      {/* Failed Status Overlay */}
      {isFailed && (
        <View
          style={[
            styles.failedRow,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderColor: theme.colors.danger,
              borderRadius: theme.radii.sm,
            },
          ]}
        >
          <View style={styles.failedLabelContainer}>
            <Ionicons name="alert-circle" size={18} color={theme.colors.danger} />
            <Text
              style={[
                styles.failedText,
                { color: theme.colors.danger, fontFamily: theme.fonts.uiMedium },
              ]}
            >
              Upload failed
            </Text>
          </View>
          {onRetryUpload && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry Voice Upload"
              style={({ pressed }) => [
                styles.retryButton,
                {
                  backgroundColor: theme.colors.primary,
                  borderColor: theme.colors.inkOutline,
                  borderRadius: theme.radii.sm,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
              onPress={onRetryUpload}
            >
              <Ionicons
                name="refresh"
                size={12}
                color={theme.colors.onPrimary}
                style={styles.retryIcon}
              />
              <Text
                style={[
                  styles.retryText,
                  {
                    color: theme.colors.onPrimary,
                    fontFamily: theme.fonts.uiSemiBold,
                  },
                ]}
              >
                Retry
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
};

export const VoiceNoteWidget = VoiceNoteCard;

const styles = StyleSheet.create({
  card: {
    padding: 14,
    gap: 10,
  },
  cassetteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 6,
    borderBottomWidth: 1,
  },
  reelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reelDot: {
    width: 10,
    height: 10,
    borderRadius: 9999,
    borderWidth: 1.5,
  },
  tapeLabel: {
    fontSize: 10,
    letterSpacing: 1,
  },
  audioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  playButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIconOffset: {
    marginLeft: 2,
  },
  deleteButton: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  trackContainer: {
    flex: 1,
    gap: 6,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  timeText: {
    fontSize: 12,
  },
  captionText: {
    fontSize: 17,
    lineHeight: 24,
    marginTop: 2,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 12,
  },
  failedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 8,
    borderWidth: 1,
  },
  failedLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  failedText: {
    fontSize: 12,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderWidth: 1,
  },
  retryIcon: {
    marginRight: 4,
  },
  retryText: {
    fontSize: 11,
  },
});
