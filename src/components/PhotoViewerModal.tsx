/**
 * PhotoViewerModal
 * Shared full-screen photograph viewer with scale-open reveal and swipe-down close.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useJournalFont, useTheme } from '@/src/theme';
import { isTestEnvironment, useReducedMotion } from '@/src/animation';

export interface PhotoViewerModalProps {
  visible: boolean;
  uri: string | null;
  caption?: string | null;
  onClose: () => void;
  onDelete?: () => void;
  closeAccessibilityLabel?: string;
}

export function PhotoViewerModal({
  visible,
  uri,
  caption,
  onClose,
  onDelete,
  closeAccessibilityLabel = 'Close photo view',
}: PhotoViewerModalProps) {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const reducedMotion = useReducedMotion();
  const skipAnimation = reducedMotion || isTestEnvironment();

  const [opacity] = useState(() => new Animated.Value(visible ? 1 : 0));
  const [scale] = useState(() => new Animated.Value(visible ? 1 : 0.93));
  const [dragY] = useState(() => new Animated.Value(0));
  const dragStartY = useRef<number | null>(null);

  useEffect(() => {
    if (!visible) return;
    dragY.setValue(0);

    if (skipAnimation) {
      opacity.setValue(1);
      scale.setValue(1);
      return;
    }

    opacity.setValue(0);
    scale.setValue(0.93);
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: theme.motion.duration.normal,
        easing: theme.motion.easing.paperEnter,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        ...theme.motion.spring.paperSettle,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [dragY, opacity, scale, skipAnimation, theme.motion, visible]);

  if (!visible || !uri) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <Animated.View
        style={[
          styles.overlay,
          { backgroundColor: theme.colors.background, opacity },
        ]}
      >
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={closeAccessibilityLabel}
              onPress={onClose}
              style={({ pressed }) => [
                styles.iconBtn,
                { opacity: pressed ? 0.65 : 1 },
              ]}
            >
              <Ionicons name="close" size={28} color={theme.colors.onSurface} />
            </Pressable>

            {onDelete ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete this photo"
                onPress={onDelete}
                style={({ pressed }) => [
                  styles.iconBtn,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <Ionicons name="trash-outline" size={24} color={theme.colors.danger} />
              </Pressable>
            ) : null}
          </View>

          <Animated.View
            onStartShouldSetResponder={() => true}
            onResponderGrant={(e) => {
              dragStartY.current = e.nativeEvent.pageY;
            }}
            onResponderMove={(e) => {
              if (dragStartY.current === null) return;
              const dy = e.nativeEvent.pageY - dragStartY.current;
              if (dy > 0) dragY.setValue(dy);
            }}
            onResponderRelease={(e) => {
              const start = dragStartY.current;
              dragStartY.current = null;
              const dy = start !== null ? e.nativeEvent.pageY - start : 0;
              if (dy > 90) {
                onClose();
              } else {
                Animated.spring(dragY, {
                  toValue: 0,
                  ...theme.motion.spring.paperSettle,
                }).start();
              }
            }}
            style={[
              styles.body,
              {
                transform: [{ translateY: dragY }, { scale }],
              },
            ]}
          >
            <Image
              source={{ uri }}
              style={styles.image}
              resizeMode="contain"
            />
            {caption ? (
              <View
                style={[
                  styles.captionBox,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                  },
                ]}
              >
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
              </View>
            ) : null}
          </Animated.View>
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  iconBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  image: {
    width: '100%',
    height: '80%',
  },
  captionBox: {
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    maxWidth: '92%',
  },
  captionText: {
    fontSize: 16,
    textAlign: 'center',
  },
});
