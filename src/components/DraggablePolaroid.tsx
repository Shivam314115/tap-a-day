/**
 * Draggable Scrapbook Sheet Items
 * Shared drag hook + physical scrapbook Polaroid photos, Video filmstrip cards,
 * Voice memo cards, and "Write Anywhere" free-placed Ink Notes that users can
 * freely position across the large pinch-zoomable journal page.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  GestureResponderEvent,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, useJournalFont } from '@/src/theme';
import { haptics } from '@/src/platform/haptics';

function useCanvasDrag(params: {
  id: string;
  x: number;
  y: number;
  zoomScale: number;
  editable: boolean;
  onDragStateChange?: (isDragging: boolean) => void;
  onMoveEnd?: (id: string, nextX: number, nextY: number) => void;
  onPress?: () => void;
}) {
  const { id, x, y, zoomScale, editable, onDragStateChange, onMoveEnd, onPress } = params;
  const [pan] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [isDragging, setIsDragging] = useState(false);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const clampedScale = Math.max(0.45, zoomScale);

  useEffect(() => {
    pan.setValue({ x: 0, y: 0 });
  }, [x, y, pan]);

  const resetDrag = () => {
    startPointRef.current = null;
    setIsDragging(false);
    pan.setValue({ x: 0, y: 0 });
    onDragStateChange?.(false);
  };

  const responderHandlers = {
    onStartShouldSetResponder: () => editable,
    onMoveShouldSetResponder: () => editable,
    onResponderGrant: (e: GestureResponderEvent) => {
      if (!editable) return;
      startPointRef.current = {
        x: e.nativeEvent.pageX,
        y: e.nativeEvent.pageY,
      };
      setIsDragging(true);
      onDragStateChange?.(true);
      haptics.light();
    },
    onResponderMove: (e: GestureResponderEvent) => {
      if (!editable || !startPointRef.current) return;
      // If user adds a second finger for pinch-zoom, yield cleanly
      if ((e.nativeEvent.touches?.length ?? 1) >= 2) {
        resetDrag();
        return;
      }
      const dx = (e.nativeEvent.pageX - startPointRef.current.x) / clampedScale;
      const dy = (e.nativeEvent.pageY - startPointRef.current.y) / clampedScale;
      pan.setValue({ x: dx, y: dy });
    },
    onResponderRelease: (e: GestureResponderEvent) => {
      if (!editable || !startPointRef.current) return;
      const dx = (e.nativeEvent.pageX - startPointRef.current.x) / clampedScale;
      const dy = (e.nativeEvent.pageY - startPointRef.current.y) / clampedScale;
      resetDrag();
      if (Math.abs(dx) < 5 && Math.abs(dy) < 5 && onPress) {
        onPress();
        return;
      }
      const nextX = Math.max(0, Math.round(x + dx));
      const nextY = Math.max(0, Math.round(y + dy));
      onMoveEnd?.(id, nextX, nextY);
    },
    onResponderTerminate: () => {
      resetDrag();
    },
  };

  return {
    pan,
    isDragging,
    responderHandlers,
  };
}

function formatDurationLabel(sec?: number | null): string {
  if (!sec || sec <= 0) return '0:15';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

export interface DraggablePolaroidProps {
  id: string;
  uri: string;
  caption?: string | null;
  x: number;
  y: number;
  tiltDeg?: number;
  zoomScale?: number;
  editable?: boolean;
  selected?: boolean;
  onDragStateChange?: (isDragging: boolean) => void;
  onMoveEnd?: (id: string, nextX: number, nextY: number) => void;
  onPress?: () => void;
  onDelete?: (id: string) => void;
}

export const DraggablePolaroid = React.memo(function DraggablePolaroid({
  id,
  uri,
  caption,
  x,
  y,
  tiltDeg = -1.5,
  zoomScale = 1,
  editable = true,
  selected = false,
  onDragStateChange,
  onMoveEnd,
  onPress,
  onDelete,
}: DraggablePolaroidProps) {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const drag = useCanvasDrag({
    id,
    x,
    y,
    zoomScale,
    editable,
    onDragStateChange,
    onMoveEnd,
    onPress,
  });

  return (
    <Animated.View
      {...drag.responderHandlers}
      style={[
        styles.polaroidFrame,
        drag.isDragging ? theme.shadows.raised : theme.shadows.polaroid,
        {
          left: Math.max(0, x),
          top: Math.max(0, y),
          backgroundColor: theme.colors.notebook.polaroidFrame,
          borderColor: drag.isDragging || selected ? theme.colors.primary : editable ? theme.colors.notebook.violet : theme.colors.outline,
          borderWidth: drag.isDragging || selected ? 1.8 : 1,
          borderRadius: theme.radii.sm,
          transform: [
            { translateX: drag.pan.x },
            { translateY: drag.pan.y },
            { rotate: `${drag.isDragging ? 0 : tiltDeg}deg` },
          ],
        },
      ]}
      accessibilityLabel={`Movable Polaroid photo${caption ? `: ${caption}` : ''}`}
    >
      <View
        style={[
          styles.tape,
          {
            backgroundColor: theme.colors.notebook.tapePeach,
            borderColor: theme.colors.outline,
          },
        ]}
      />

      {editable && onDelete && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Remove Polaroid photo"
          hitSlop={8}
          onPress={() => onDelete(id)}
          style={[
            styles.deleteBtn,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Ionicons name="close" size={12} color={theme.colors.danger} />
        </Pressable>
      )}

      <Image source={{ uri }} style={styles.photo} resizeMode="cover" />

      {caption ? (
        <Text
          numberOfLines={2}
          style={[
            styles.caption,
            {
              color: journalFont.inkColor,
              fontFamily: journalFont.fontFamily,
            },
          ]}
        >
          {caption}
        </Text>
      ) : (
        <Text
          style={[
            styles.dragHint,
            { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
          ]}
        >
          Drag photo anywhere
        </Text>
      )}
    </Animated.View>
  );
});

export interface DraggableVideoCardProps {
  id: string;
  thumbnailUri?: string | null;
  caption?: string | null;
  durationSec?: number | null;
  x: number;
  y: number;
  zoomScale?: number;
  editable?: boolean;
  selected?: boolean;
  onDragStateChange?: (isDragging: boolean) => void;
  onMoveEnd?: (id: string, nextX: number, nextY: number) => void;
  onPress?: () => void;
  onDelete?: (id: string) => void;
}

export const DraggableVideoCard = React.memo(function DraggableVideoCard({
  id,
  thumbnailUri,
  caption,
  durationSec,
  x,
  y,
  zoomScale = 1,
  editable = true,
  selected = false,
  onDragStateChange,
  onMoveEnd,
  onPress,
  onDelete,
}: DraggableVideoCardProps) {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const drag = useCanvasDrag({
    id,
    x,
    y,
    zoomScale,
    editable,
    onDragStateChange,
    onMoveEnd,
    onPress,
  });

  return (
    <Animated.View
      {...drag.responderHandlers}
      style={[
        styles.polaroidFrame,
        drag.isDragging ? theme.shadows.raised : theme.shadows.polaroid,
        {
          left: Math.max(0, x),
          top: Math.max(0, y),
          backgroundColor: theme.colors.notebook.polaroidFrame,
          borderColor: drag.isDragging || selected ? theme.colors.primary : editable ? theme.colors.notebook.violet : theme.colors.outline,
          borderWidth: drag.isDragging || selected ? 1.8 : 1,
          borderRadius: theme.radii.sm,
          transform: [
            { translateX: drag.pan.x },
            { translateY: drag.pan.y },
            { rotate: `${drag.isDragging ? 0 : 1.2}deg` },
          ],
        },
      ]}
      accessibilityLabel={`Movable video clip${caption ? `: ${caption}` : ''}`}
    >
      <View
        style={[
          styles.tape,
          {
            backgroundColor: theme.colors.notebook.tapePeach,
            borderColor: theme.colors.outline,
          },
        ]}
      />

      {editable && onDelete && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Remove video from page"
          hitSlop={8}
          onPress={() => onDelete(id)}
          style={[
            styles.deleteBtn,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Ionicons name="close" size={12} color={theme.colors.danger} />
        </Pressable>
      )}

      <View
        style={[
          styles.videoThumbBox,
          {
            backgroundColor: theme.colors.surfaceVariant,
            borderColor: theme.colors.outline,
          },
        ]}
      >
        {thumbnailUri ? (
          <Image source={{ uri: thumbnailUri }} style={styles.photo} resizeMode="cover" />
        ) : (
          <Ionicons name="videocam" size={28} color={theme.colors.primary} />
        )}
        <View
          style={[
            styles.videoBadge,
            {
              backgroundColor: theme.colors.backdrop,
              borderRadius: theme.radii.sm,
            },
          ]}
        >
          <Ionicons name="play" size={10} color={theme.colors.onPrimary} />
          <Text
            style={[
              styles.videoBadgeText,
              { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiSemiBold },
            ]}
          >
            {formatDurationLabel(durationSec)}
          </Text>
        </View>
      </View>

      <Text
        numberOfLines={2}
        style={[
          styles.caption,
          {
            color: caption ? journalFont.inkColor : theme.colors.onSurfaceMuted,
            fontFamily: caption ? journalFont.fontFamily : theme.fonts.uiMedium,
            fontSize: caption ? 13 : 10,
          },
        ]}
      >
        {caption || 'Drag video anywhere'}
      </Text>
    </Animated.View>
  );
});

export interface DraggableVoiceCardProps {
  id: string;
  caption?: string | null;
  durationSec?: number | null;
  x: number;
  y: number;
  zoomScale?: number;
  editable?: boolean;
  onDragStateChange?: (isDragging: boolean) => void;
  onMoveEnd?: (id: string, nextX: number, nextY: number) => void;
  onPress?: () => void;
  onDelete?: (id: string) => void;
}

export const DraggableVoiceCard = React.memo(function DraggableVoiceCard({
  id,
  caption,
  durationSec,
  x,
  y,
  zoomScale = 1,
  editable = true,
  onDragStateChange,
  onMoveEnd,
  onPress,
  onDelete,
}: DraggableVoiceCardProps) {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const drag = useCanvasDrag({
    id,
    x,
    y,
    zoomScale,
    editable,
    onDragStateChange,
    onMoveEnd,
    onPress,
  });

  return (
    <Animated.View
      {...drag.responderHandlers}
      style={[
        styles.voiceCard,
        drag.isDragging ? theme.shadows.raised : theme.shadows.paper,
        {
          left: Math.max(0, x),
          top: Math.max(0, y),
          backgroundColor: theme.colors.surface,
          borderColor: drag.isDragging
            ? theme.colors.primary
            : theme.colors.notebook.violet,
          borderRadius: theme.radii.sm,
          transform: [
            { translateX: drag.pan.x },
            { translateY: drag.pan.y },
          ],
        },
      ]}
      accessibilityLabel={`Movable voice note${caption ? `: ${caption}` : ''}`}
    >
      {editable && onDelete && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Remove voice note from page"
          hitSlop={8}
          onPress={() => onDelete(id)}
          style={[
            styles.deleteBtn,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Ionicons name="close" size={12} color={theme.colors.danger} />
        </Pressable>
      )}

      <View style={styles.voiceTopRow}>
        <View
          style={[
            styles.voiceMicPill,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Ionicons name="mic" size={14} color={theme.colors.notebook.violet} />
        </View>
        <View style={styles.voiceMetaCol}>
          <Text
            style={[
              styles.voiceTitle,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Voice Memo · {formatDurationLabel(durationSec)}
          </Text>
          <Text
            numberOfLines={2}
            style={[
              styles.voiceCaption,
              {
                color: caption ? journalFont.inkColor : theme.colors.onSurfaceMuted,
                fontFamily: caption ? journalFont.fontFamily : theme.fonts.ui,
              },
            ]}
          >
            {caption || 'Drag voice card anywhere'}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
});

export interface DraggableInkNoteProps {
  id: string;
  text: string;
  x: number;
  y: number;
  zoomScale?: number;
  editable?: boolean;
  onDragStateChange?: (isDragging: boolean) => void;
  onChangeText?: (id: string, nextText: string) => void;
  onMoveEnd?: (id: string, nextX: number, nextY: number) => void;
  onDelete?: (id: string) => void;
}

export const DraggableInkNote = React.memo(function DraggableInkNote({
  id,
  text,
  x,
  y,
  zoomScale = 1,
  editable = true,
  onDragStateChange,
  onChangeText,
  onMoveEnd,
  onDelete,
}: DraggableInkNoteProps) {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const drag = useCanvasDrag({
    id,
    x,
    y,
    zoomScale,
    editable,
    onDragStateChange,
    onMoveEnd,
  });

  return (
    <Animated.View
      style={[
        styles.inkNoteBox,
        drag.isDragging ? theme.shadows.raised : theme.shadows.paper,
        {
          left: Math.max(0, x),
          top: Math.max(0, y),
          backgroundColor: theme.colors.surface,
          borderColor: drag.isDragging
            ? theme.colors.primary
            : theme.colors.notebook.marginPink,
          borderRadius: theme.radii.sm,
          transform: [
            { translateX: drag.pan.x },
            { translateY: drag.pan.y },
          ],
        },
      ]}
    >
      <View {...drag.responderHandlers} style={styles.inkNoteHeader}>
        <Ionicons name="move" size={12} color={theme.colors.onSurfaceMuted} />
        <Text
          style={[
            styles.inkNoteGripLabel,
            { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
          ]}
        >
          Note
        </Text>
        {editable && onDelete && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete floating note"
            hitSlop={8}
            onPress={() => onDelete(id)}
          >
            <Ionicons name="close" size={14} color={theme.colors.danger} />
          </Pressable>
        )}
      </View>

      {editable ? (
        <TextInput
          value={text}
          onChangeText={(val) => onChangeText?.(id, val)}
          placeholder="Write anywhere..."
          placeholderTextColor={theme.colors.onSurfaceMuted}
          multiline
          style={[
            styles.inkNoteInput,
            {
              color: journalFont.inkColor,
              fontFamily: journalFont.fontFamily,
              fontSize: Math.max(14, journalFont.fontSize - 2),
              includeFontPadding: false,
            },
          ]}
        />
      ) : (
        <Text
          style={[
            styles.inkNoteInput,
            {
              color: journalFont.inkColor,
              fontFamily: journalFont.fontFamily,
              fontSize: Math.max(14, journalFont.fontSize - 2),
            },
          ]}
        >
          {text}
        </Text>
      )}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  polaroidFrame: {
    position: 'absolute',
    width: 156,
    paddingTop: 8,
    paddingHorizontal: 8,
    paddingBottom: 10,
    borderWidth: 1,
    zIndex: 8,
  },
  tape: {
    position: 'absolute',
    top: -6,
    alignSelf: 'center',
    width: 42,
    height: 12,
    borderWidth: 0.5,
    opacity: 0.85,
  },
  deleteBtn: {
    position: 'absolute',
    right: -6,
    top: -6,
    width: 22,
    height: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  photo: {
    width: '100%',
    height: 102,
  },
  videoThumbBox: {
    width: '100%',
    height: 102,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 0.5,
  },
  videoBadge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  videoBadgeText: {
    fontSize: 10,
  },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
    textAlign: 'center',
  },
  dragHint: {
    fontSize: 10,
    marginTop: 5,
    textAlign: 'center',
  },
  voiceCard: {
    position: 'absolute',
    width: 196,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderWidth: 1,
    zIndex: 8,
  },
  voiceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  voiceMicPill: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceMetaCol: {
    flex: 1,
    gap: 2,
  },
  voiceTitle: {
    fontSize: 12,
  },
  voiceCaption: {
    fontSize: 12,
    lineHeight: 16,
  },
  inkNoteBox: {
    position: 'absolute',
    width: 176,
    minHeight: 74,
    padding: 8,
    borderWidth: 1,
    zIndex: 9,
  },
  inkNoteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
    paddingVertical: 2,
  },
  inkNoteGripLabel: {
    fontSize: 10,
    flex: 1,
    marginLeft: 4,
  },
  inkNoteInput: {
    minHeight: 40,
    textAlignVertical: 'top',
  },
});
