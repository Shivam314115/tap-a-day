import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  View,
  StyleSheet,
  ViewStyle,
  TouchableWithoutFeedback,
} from 'react-native';
import { useTheme } from '@/src/theme';
import { isTestEnvironment, useReducedMotion } from '@/src/animation';

export interface AppBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  style?: ViewStyle;
}

export function AppBottomSheet({ visible, onClose, children, style }: AppBottomSheetProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const skipAnimation = reducedMotion || isTestEnvironment();

  const [prevVisible, setPrevVisible] = useState(visible);
  const [isClosing, setIsClosing] = useState(false);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    setIsClosing(!visible && !skipAnimation);
  }

  const [backdropOpacity] = useState(() => new Animated.Value(visible ? 1 : 0));
  const [sheetTranslateY] = useState(() => new Animated.Value(visible ? 0 : 320));
  const dragStartY = useRef<number | null>(null);

  useEffect(() => {
    if (visible) {
      if (skipAnimation) {
        backdropOpacity.setValue(1);
        sheetTranslateY.setValue(0);
        return;
      }
      backdropOpacity.setValue(0);
      sheetTranslateY.setValue(320);
      const anim = Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: theme.motion.duration.normal,
          easing: theme.motion.easing.paperEnter,
          useNativeDriver: true,
        }),
        Animated.spring(sheetTranslateY, {
          toValue: 0,
          ...theme.motion.spring.sheetSlide,
        }),
      ]);
      anim.start();
      return () => anim.stop();
    } else if (isClosing) {
      if (skipAnimation) {
        backdropOpacity.setValue(0);
        sheetTranslateY.setValue(320);
        return;
      }
      const anim = Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: theme.motion.duration.fast,
          easing: theme.motion.easing.paperExit,
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 360,
          duration: theme.motion.duration.normal,
          easing: theme.motion.easing.paperExit,
          useNativeDriver: true,
        }),
      ]);
      anim.start(({ finished }) => {
        if (finished) {
          setIsClosing(false);
        }
      });
      return () => anim.stop();
    }
  }, [backdropOpacity, isClosing, sheetTranslateY, skipAnimation, theme.motion, visible]);

  return (
    <Modal
      transparent
      visible={visible || isClosing}
      animationType="none"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <Animated.View
          style={[
            styles.backdrop,
            { backgroundColor: theme.colors.backdrop, opacity: backdropOpacity },
          ]}
        >
          <TouchableWithoutFeedback>
            <Animated.View
              onMoveShouldSetResponder={(e) => {
                if (dragStartY.current === null) {
                  dragStartY.current = e.nativeEvent.pageY;
                }
                return e.nativeEvent.pageY - dragStartY.current > 10;
              }}
              onResponderMove={(e) => {
                if (dragStartY.current === null) return;
                const dy = e.nativeEvent.pageY - dragStartY.current;
                if (dy > 0) sheetTranslateY.setValue(dy);
              }}
              onResponderRelease={(e) => {
                const start = dragStartY.current;
                dragStartY.current = null;
                const dy = start !== null ? e.nativeEvent.pageY - start : 0;
                if (dy > 80) {
                  onClose();
                } else {
                  Animated.spring(sheetTranslateY, {
                    toValue: 0,
                    ...theme.motion.spring.sheetSlide,
                  }).start();
                }
              }}
              onResponderTerminate={() => {
                dragStartY.current = null;
                Animated.spring(sheetTranslateY, {
                  toValue: 0,
                  ...theme.motion.spring.sheetSlide,
                }).start();
              }}
              style={[
                styles.sheet,
                theme.shadows.sheet,
                {
                  backgroundColor: theme.colors.surface,
                  borderTopLeftRadius: theme.radii.lg,
                  borderTopRightRadius: theme.radii.lg,
                  borderTopWidth: 1,
                  borderColor: theme.colors.outline,
                  paddingHorizontal: theme.spacing.screenPadding,
                  paddingBottom: theme.spacing.xl,
                  paddingTop: theme.spacing.md,
                  transform: [{ translateY: sheetTranslateY }],
                },
                style,
              ]}
            >
              <View
                style={[
                  styles.handle,
                  {
                    backgroundColor: theme.colors.notebook.marginPink,
                    borderRadius: theme.radii.full,
                  },
                ]}
              />
              {children}
            </Animated.View>
          </TouchableWithoutFeedback>
        </Animated.View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

export const PaperBottomSheet = AppBottomSheet;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopWidth: 1,
    minHeight: 220,
    width: '100%',
  },
  handle: {
    width: 44,
    height: 4,
    alignSelf: 'center',
    marginBottom: 16,
  },
});
