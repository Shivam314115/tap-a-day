import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View, Pressable } from 'react-native';
import { useTheme } from '@/src/theme';
import { isTestEnvironment, useReducedMotion } from '@/src/animation';

export interface WaveformVisualizerProps {
  mode: 'live' | 'playback';
  metering?: number; // 0.0 to 1.0
  progress?: number; // 0.0 to 1.0 for playback
  isActive?: boolean;
  onSeek?: (progress: number) => void;
  barCount?: number;
  height?: number;
}

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({
  mode,
  metering = 0.5,
  progress = 0,
  isActive = mode === 'live',
  onSeek,
  barCount = 28,
  height = 48,
}) => {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const [pulsePhase] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!isActive || reducedMotion || isTestEnvironment()) {
      pulsePhase.stopAnimation();
      pulsePhase.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulsePhase, {
          toValue: 1,
          duration: theme.motion.duration.expressive,
          easing: theme.motion.easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(pulsePhase, {
          toValue: 0,
          duration: theme.motion.duration.expressive,
          easing: theme.motion.easing.linear,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isActive, pulsePhase, reducedMotion, theme.motion.duration.expressive, theme.motion.easing.linear]);

  const staticHeights = React.useMemo(() => {
    return Array.from({ length: barCount }, (_, i) => {
      const x = i / (barCount - 1);
      const bell = Math.sin(x * Math.PI);
      const harmonic = 0.5 + 0.5 * Math.sin(x * Math.PI * 4);
      const minHeight = 0.15;
      return Math.max(minHeight, Math.min(1.0, bell * 0.7 + harmonic * 0.3));
    });
  }, [barCount]);

  const handleBarPress = (index: number) => {
    if (mode === 'playback' && onSeek) {
      const seekRatio = Math.max(0, Math.min(1, index / (barCount - 1)));
      onSeek(seekRatio);
    }
  };

  return (
    <View
      style={[styles.container, { height }]}
      accessibilityRole={mode === 'playback' ? 'adjustable' : 'image'}
      accessibilityLabel={
        mode === 'playback'
          ? `Audio waveform at ${Math.round(progress * 100)}%`
          : 'Live audio recording waveform'
      }
    >
      {staticHeights.map((normHeight, index) => {
        const barProgress = index / (barCount - 1);
        const isPast = mode === 'playback' && barProgress <= progress;

        const liveScale =
          mode === 'live'
            ? Math.max(0.2, normHeight * (0.4 + metering * 0.8))
            : normHeight;

        const barHeight = Math.max(4, Math.round(liveScale * height));

        const isCurrentBar =
          mode === 'playback' &&
          isActive &&
          Math.abs(barProgress - progress) < 1 / Math.max(barCount - 1, 1);

        const barScaleY = isCurrentBar
          ? pulsePhase.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.2] })
          : mode === 'live' && isActive
            ? pulsePhase.interpolate({
                inputRange: [0, 1],
                outputRange: index % 2 === 0 ? [0.88, 1.12] : [1.08, 0.9],
              })
            : 1;

        return (
          <Pressable
            key={index}
            disabled={mode !== 'playback'}
            onPress={() => handleBarPress(index)}
            style={styles.barPressArea}
          >
            <Animated.View
              style={[
                styles.bar,
                {
                  height: barHeight,
                  transform: [{ scaleY: barScaleY }],
                  backgroundColor:
                    isPast || mode === 'live'
                      ? theme.colors.notebook.violet
                      : theme.colors.outline,
                  borderRadius: theme.radii.full,
                },
              ]}
            />
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    width: '100%',
    paddingHorizontal: 8,
  },
  barPressArea: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    width: 3.5,
  },
});
