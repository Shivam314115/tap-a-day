/**
 * Centralized Paper & Ink Motion System
 * Every token reflects a physical notebook interaction: paper pressing/sliding,
 * ink stamps, Polaroid settling, and calm handwritten reveals.
 */

import { Easing } from 'react-native';

export const motion = {
  duration: {
    instant: 100,
    fast: 150,
    normal: 220,
    deliberate: 300,
    expressive: 400,
    pageTransition: 320,
    pulse: 400,
  },
  easing: {
    easeOut: 'ease-out',
    paperEnter: Easing.out(Easing.cubic),
    paperExit: Easing.in(Easing.cubic),
    inkStroke: Easing.out(Easing.quad),
    gentle: Easing.inOut(Easing.ease),
    linear: Easing.linear,
  },
  spring: {
    paperPress: {
      tension: 260,
      friction: 22,
      useNativeDriver: true,
    },
    paperSettle: {
      tension: 180,
      friction: 20,
      useNativeDriver: true,
    },
    stickerPop: {
      tension: 220,
      friction: 16,
      useNativeDriver: true,
    },
    sheetSlide: {
      tension: 160,
      friction: 22,
      useNativeDriver: true,
    },
  },
  presets: {
    paperPress: {
      scaleTo: 0.97,
      translateY: 1.5,
      pressedOpacity: 0.9,
      duration: 150,
    },
    secondaryPress: {
      scaleTo: 0.985,
      pressedOpacity: 0.8,
      duration: 150,
    },
    paperLift: {
      scaleTo: 0.985,
      translateY: 1,
      duration: 150,
    },
    paperReveal: {
      translateY: 12,
      duration: 300,
      staggerMs: 40,
    },
    paperSlide: {
      translateX: 28,
      duration: 280,
    },
    inkStamp: {
      fromScale: 0.86,
      toScale: 1,
      duration: 220,
    },
    inkDraw: {
      duration: 300,
    },
    photoDrop: {
      fromScale: 0.96,
      translateY: 10,
      duration: 300,
    },
    stickerPop: {
      fromScale: 0.9,
      toScale: 1,
      duration: 220,
    },
    pageSlide: {
      duration: 320,
    },
    gentleFade: {
      duration: 220,
    },
  },
} as const;

export type MotionToken = typeof motion;
