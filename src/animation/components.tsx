/**
 * Reusable Paper & Ink Animated Components
 * - AnimatedNotebookEntrance: staggered page-card / row entry
 * - AnimatedInkCircle: hand-drawn SVG ink circle around selected dates/cells
 * - AnimatedSaveStamp: ink checkmark stamp when memory persists locally
 * - AnimatedPencilLoader: quiet nib/pencil drawing indicator replacing generic spinners
 * - AnimatedDoodleCharacter: subtle notebook empty-state doodle with gentle breathing
 */

import React, { useEffect, useState } from 'react';
import { Animated, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/src/theme';
import {
  isTestEnvironment,
  useEntranceAnimation,
  useInkDrawProgress,
  useReducedMotion,
} from './hooks';

const AnimatedPath = Animated.createAnimatedComponent(Path);

export interface AnimatedNotebookEntranceProps {
  children: React.ReactNode;
  index?: number;
  delay?: number;
  translateY?: number;
  style?: StyleProp<ViewStyle>;
  triggerKey?: string | number;
}

/**
 * Wraps cards or sections so they settle smoothly onto the notebook sheet
 * with a short, capped stagger (`<= 240ms`).
 */
export function AnimatedNotebookEntrance({
  children,
  index = 0,
  delay,
  translateY,
  style,
  triggerKey,
}: AnimatedNotebookEntranceProps) {
  const { motion } = useTheme();
  const computedDelay =
    delay ?? Math.min(index, 6) * motion.presets.paperReveal.staggerMs;

  const animatedStyle = useEntranceAnimation({
    delay: computedDelay,
    translateY: translateY ?? motion.presets.paperReveal.translateY,
    duration: motion.duration.deliberate,
    triggerKey,
  });

  return (
    <Animated.View style={[animatedStyle, style]}>
      {children}
    </Animated.View>
  );
}

export interface AnimatedInkCircleProps {
  size: number;
  color: string;
  active: boolean;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Slightly imperfect hand-drawn SVG circle that strokes cleanly around a
 * calendar date or heatmap square when selected.
 */
export function AnimatedInkCircle({
  size,
  color,
  active,
  strokeWidth = 2,
  style,
}: AnimatedInkCircleProps) {
  const { motion } = useTheme();
  const progress = useInkDrawProgress(active, motion.duration.deliberate);

  if (!active) return null;

  const r = (size - strokeWidth * 2) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r + 8;

  // Slightly organic closed loop path rather than a rigid geometric circle
  const d = [
    `M ${cx} ${cy - r}`,
    `C ${cx + r * 0.62} ${cy - r - 0.8}, ${cx + r + 0.8} ${cy - r * 0.55}, ${cx + r} ${cy}`,
    `C ${cx + r - 0.5} ${cy + r * 0.6}, ${cx + r * 0.55} ${cy + r + 0.7}, ${cx} ${cy + r}`,
    `C ${cx - r * 0.6} ${cy + r - 0.6}, ${cx - r - 0.7} ${cy + r * 0.52}, ${cx - r} ${cy}`,
    `C ${cx - r + 0.5} ${cy - r * 0.58}, ${cx - r * 0.52} ${cy - r + 0.6}, ${cx + 1} ${cy - r}`,
  ].join(' ');

  const strokeDashoffset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [circumference, 0],
  });

  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.centered,
        style,
      ]}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <AnimatedPath
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={`${circumference}`}
          strokeDashoffset={strokeDashoffset}
        />
      </Svg>
    </View>
  );
}

export interface AnimatedSaveStampProps {
  visible: boolean;
  label?: string;
  color?: string;
}

/**
 * Hand-inked checkmark seal + status label that stamps quietly after save.
 */
export function AnimatedSaveStamp({
  visible,
  label = 'Saved locally',
  color,
}: AnimatedSaveStampProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const strokeColor = color ?? theme.colors.notebook.inkColors.green;
  const progress = useInkDrawProgress(visible, theme.motion.duration.normal);
  const [scale] = useState(() => new Animated.Value(visible ? 1 : 0.88));
  const [opacity] = useState(() => new Animated.Value(visible ? 1 : 0));

  useEffect(() => {
    if (!visible) {
      opacity.setValue(0);
      return;
    }
    if (reducedMotion || isTestEnvironment()) {
      scale.setValue(1);
      opacity.setValue(1);
      return;
    }
    scale.setValue(0.88);
    opacity.setValue(0);
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: theme.motion.duration.fast,
        easing: theme.motion.easing.paperEnter,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        ...theme.motion.spring.stickerPop,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [opacity, reducedMotion, scale, theme.motion, visible]);

  if (!visible) return null;

  const dashLength = 28;
  const strokeDashoffset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [dashLength, 0],
  });

  return (
    <Animated.View
      style={[
        styles.saveStampRow,
        { opacity, transform: [{ scale }] },
      ]}
      accessibilityLiveRegion="polite"
    >
      <Svg width={16} height={16} viewBox="0 0 18 18">
        <AnimatedPath
          d="M 3.5 9.5 L 7.2 13.2 L 14.5 5.2"
          fill="none"
          stroke={strokeColor}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={`${dashLength}`}
          strokeDashoffset={strokeDashoffset}
        />
      </Svg>
      <Text
        style={[
          styles.saveStampLabel,
          { color: strokeColor, fontFamily: theme.fonts.uiMedium },
        ]}
      >
        {label}
      </Text>
    </Animated.View>
  );
}

export interface AnimatedPencilLoaderProps {
  size?: number;
  color?: string;
  label?: string;
}

/**
 * Restrained pencil-scribble loader replacing generic ActivityIndicator spinners.
 * Gently rocks a hand-drawn pencil mark back and forth above a paper rule.
 */
export function AnimatedPencilLoader({
  size = 28,
  color,
  label,
}: AnimatedPencilLoaderProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const strokeColor = color ?? theme.colors.notebook.violet;
  const [shift] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reducedMotion || isTestEnvironment()) {
      shift.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shift, {
          toValue: 1,
          duration: theme.motion.duration.expressive,
          easing: theme.motion.easing.gentle,
          useNativeDriver: true,
        }),
        Animated.timing(shift, {
          toValue: -1,
          duration: theme.motion.duration.expressive,
          easing: theme.motion.easing.gentle,
          useNativeDriver: true,
        }),
        Animated.timing(shift, {
          toValue: 0,
          duration: theme.motion.duration.fast,
          easing: theme.motion.easing.gentle,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reducedMotion, shift, theme.motion.duration.expressive, theme.motion.duration.fast, theme.motion.easing.gentle]);

  const translateX = shift.interpolate({
    inputRange: [-1, 1],
    outputRange: [-3, 3],
  });
  const rotate = shift.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-6deg', '6deg'],
  });

  return (
    <View
      style={styles.loaderContainer}
      accessibilityRole="progressbar"
      accessibilityLabel={label || 'Loading'}
    >
      <Animated.View style={{ transform: [{ translateX }, { rotate }] }}>
        <Svg width={size} height={size} viewBox="0 0 28 28">
          <Path
            d="M 19.5 4.5 L 23.5 8.5 L 10 22 L 5 23 L 6 18 Z"
            fill="none"
            stroke={strokeColor}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M 16.5 7.5 L 20.5 11.5"
            fill="none"
            stroke={strokeColor}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        </Svg>
      </Animated.View>
      <Svg width={size * 1.1} height={6} viewBox="0 0 32 6">
        <Path
          d="M 2 3 Q 10 1.5, 16 3 T 30 3"
          fill="none"
          stroke={theme.colors.notebook.notebookBlue}
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      </Svg>
      {label ? (
        <Text
          style={[
            styles.loaderLabel,
            { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
          ]}
        >
          {label}
        </Text>
      ) : null}
    </View>
  );
}

export interface AnimatedDoodleCharacterProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Adds a very subtle, non-distracting paper float/tilt to empty-state doodles.
 */
export function AnimatedDoodleCharacter({
  children,
  style,
}: AnimatedDoodleCharacterProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const [drift] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reducedMotion || isTestEnvironment()) {
      drift.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 1800,
          easing: theme.motion.easing.gentle,
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 1800,
          easing: theme.motion.easing.gentle,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [drift, reducedMotion, theme.motion.easing.gentle]);

  const translateY = drift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -3],
  });
  const rotate = drift.interpolate({
    inputRange: [0, 1],
    outputRange: ['-1.5deg', '1.5deg'],
  });

  return (
    <Animated.View style={[{ transform: [{ translateY }, { rotate }] }, style]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveStampRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  saveStampLabel: {
    fontSize: 12,
  },
  loaderContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  loaderLabel: {
    fontSize: 13,
    marginTop: 4,
  },
});
