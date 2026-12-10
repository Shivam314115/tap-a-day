/**
 * Centralized Animation Hooks — Illustrated Analog Paper Notebook
 *
 * All hooks:
 * - Source timings/curves strictly from `theme.motion` tokens
 * - Respect `useReducedMotion()` (`AccessibilityInfo`)
 * - Use `useNativeDriver: true` for transform & opacity
 * - Stop active animations on unmount and guard infinite loops in Jest
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { motion } from '@/src/theme/motion';
import { haptics } from '@/src/platform/haptics';

export function isTestEnvironment(): boolean {
  return typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';
}

/**
 * Tracks OS-level "Reduce Motion" accessibility preference.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let mounted = true;
    const maybePromise = AccessibilityInfo.isReduceMotionEnabled?.();
    if (maybePromise && typeof maybePromise.then === 'function') {
      maybePromise
        .then((enabled) => {
          if (mounted) setReduced(Boolean(enabled));
        })
        .catch(() => {
          // Fallback safely to false if unsupported
        });
    }

    const subscription = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      (enabled: boolean) => {
        if (mounted) setReduced(Boolean(enabled));
      },
    );

    return () => {
      mounted = false;
      subscription?.remove?.();
    };
  }, []);

  return reduced;
}

export interface PressAnimationOptions {
  scaleTo?: number;
  translateY?: number;
  haptic?: false | 'light' | 'selection';
  disabled?: boolean;
}

/**
 * Tactile paper-press physics: slight downward nudge + subtle scale contraction,
 * releasing smoothly with restrained paper spring.
 */
export function usePressAnimation(options: PressAnimationOptions = {}) {
  const {
    scaleTo = motion.presets.paperPress.scaleTo,
    translateY = motion.presets.paperPress.translateY,
    haptic = 'light',
    disabled = false,
  } = options;

  const reducedMotion = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const [offsetY] = useState(() => new Animated.Value(0));

  const onPressIn = useCallback(() => {
    if (disabled) return;
    if (haptic === 'selection') haptics.selection();
    else if (haptic === 'light') haptics.light();

    if (reducedMotion) {
      scale.setValue(scaleTo);
      offsetY.setValue(translateY);
      return;
    }

    Animated.parallel([
      Animated.timing(scale, {
        toValue: scaleTo,
        duration: motion.duration.fast,
        easing: motion.easing.inkStroke,
        useNativeDriver: true,
      }),
      Animated.timing(offsetY, {
        toValue: translateY,
        duration: motion.duration.fast,
        easing: motion.easing.inkStroke,
        useNativeDriver: true,
      }),
    ]).start();
  }, [disabled, haptic, offsetY, reducedMotion, scale, scaleTo, translateY]);

  const onPressOut = useCallback(() => {
    if (reducedMotion) {
      scale.setValue(1);
      offsetY.setValue(0);
      return;
    }

    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        ...motion.spring.paperPress,
      }),
      Animated.spring(offsetY, {
        toValue: 0,
        ...motion.spring.paperPress,
      }),
    ]).start();
  }, [offsetY, reducedMotion, scale]);

  return {
    animatedStyle: {
      transform: [{ scale }, { translateY: offsetY }],
    },
    pressHandlers: {
      onPressIn,
      onPressOut,
    },
  };
}

export interface EntranceAnimationOptions {
  delay?: number;
  translateY?: number;
  fromScale?: number;
  duration?: number;
  triggerKey?: string | number;
  disabled?: boolean;
}

/**
 * Calm paper-entry reveal: slides subtly up onto the page with ease-out fade.
 */
export function useEntranceAnimation(options: EntranceAnimationOptions = {}) {
  const {
    delay = 0,
    translateY = motion.presets.paperReveal.translateY,
    fromScale = 0.99,
    duration = motion.duration.deliberate,
    triggerKey,
    disabled = false,
  } = options;

  const reducedMotion = useReducedMotion();
  const skipAnimation = reducedMotion || disabled || isTestEnvironment();

  const [opacity] = useState(() => new Animated.Value(skipAnimation ? 1 : 0));
  const [offsetY] = useState(() => new Animated.Value(skipAnimation ? 0 : translateY));
  const [scale] = useState(() => new Animated.Value(skipAnimation ? 1 : fromScale));

  useEffect(() => {
    if (skipAnimation) {
      opacity.setValue(1);
      offsetY.setValue(0);
      scale.setValue(1);
      return;
    }

    opacity.setValue(0);
    offsetY.setValue(translateY);
    scale.setValue(fromScale);

    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration,
        delay,
        easing: motion.easing.paperEnter,
        useNativeDriver: true,
      }),
      Animated.timing(offsetY, {
        toValue: 0,
        duration,
        delay,
        easing: motion.easing.paperEnter,
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration,
        delay,
        easing: motion.easing.paperEnter,
        useNativeDriver: true,
      }),
    ]);

    anim.start();
    return () => anim.stop();
  }, [delay, duration, fromScale, offsetY, opacity, scale, skipAnimation, translateY, triggerKey]);

  return {
    opacity,
    transform: [{ translateY: offsetY }, { scale }],
  };
}

/**
 * Sticker / rubber-stamp pop when toggled to active state.
 */
export function useStampAnimation(
  active: boolean,
  options: { fromScale?: number; haptic?: boolean } = {},
) {
  const { fromScale = motion.presets.inkStamp.fromScale, haptic = false } = options;
  const reducedMotion = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const prevActive = useRef(active);

  useEffect(() => {
    const didBecomeActive = !prevActive.current && active;
    prevActive.current = active;

    if (!didBecomeActive) return;
    if (haptic) haptics.selection();

    if (reducedMotion || isTestEnvironment()) {
      scale.setValue(1);
      return;
    }

    scale.setValue(fromScale);
    const anim = Animated.spring(scale, {
      toValue: 1,
      ...motion.spring.stickerPop,
    });
    anim.start();
    return () => anim.stop();
  }, [active, fromScale, haptic, reducedMotion, scale]);

  return {
    transform: [{ scale }],
  };
}

/**
 * Progress value [0..1] for SVG stroke-dashoffset drawing animations.
 * Note: SVG strokeDashoffset requires `useNativeDriver: false`.
 */
export function useInkDrawProgress(
  active: boolean,
  duration: number = motion.duration.deliberate,
) {
  const reducedMotion = useReducedMotion();
  const skip = reducedMotion || isTestEnvironment();
  const [progress] = useState(() => new Animated.Value(active ? 1 : 0));

  useEffect(() => {
    if (!active) {
      progress.setValue(0);
      return;
    }
    if (skip) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration,
      easing: motion.easing.inkStroke,
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [active, duration, progress, skip]);

  return progress;
}
