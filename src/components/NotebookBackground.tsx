import React, { useId, useState } from 'react';
import { View, StyleSheet, ViewStyle, LayoutChangeEvent } from 'react-native';
import Svg, { Defs, Pattern, Line, Rect, Circle } from 'react-native-svg';
import { useTheme, NOTEBOOK_LINE_HEIGHT } from '@/src/theme';

export type NotebookBackgroundVariant = 'fullNotebook' | 'subtlePaper' | 'plainPaper';

export interface NotebookBackgroundProps {
  variant?: NotebookBackgroundVariant;
  lineSpacing?: number;
  marginLeft?: number;
  showGrain?: boolean;
  children?: React.ReactNode;
  style?: ViewStyle;
}

export function NotebookBackground({
  variant = 'fullNotebook',
  lineSpacing = NOTEBOOK_LINE_HEIGHT,
  marginLeft = 44,
  showGrain = true,
  children,
  style,
}: NotebookBackgroundProps) {
  const theme = useTheme();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const ruledPatternId = `nb_ruled_${uid}`;
  const grainPatternId = `nb_grain_${uid}`;
  const [measuredHeight, setMeasuredHeight] = useState<number | null>(null);

  const handleLayout = (e: LayoutChangeEvent) => {
    const nextHeight = Math.ceil(e.nativeEvent.layout.height);
    if (nextHeight > 0 && nextHeight !== measuredHeight) {
      setMeasuredHeight(nextHeight);
    }
  };

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.container,
        { backgroundColor: theme.colors.background },
        style,
      ]}
    >
      {variant !== 'plainPaper' && (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={StyleSheet.absoluteFill}
        >
          <Svg
            width="100%"
            height={measuredHeight ? measuredHeight : '100%'}
            style={StyleSheet.absoluteFill}
          >
            <Defs>
              {showGrain && (
                <Pattern
                  id={grainPatternId}
                  width={36}
                  height={36}
                  patternUnits="userSpaceOnUse"
                >
                  <Circle
                    cx={6}
                    cy={9}
                    r={0.65}
                    fill={theme.colors.notebook.grainDot}
                    fillOpacity={0.04}
                  />
                  <Circle
                    cx={21}
                    cy={17}
                    r={0.5}
                    fill={theme.colors.notebook.grainDot}
                    fillOpacity={0.035}
                  />
                  <Circle
                    cx={31}
                    cy={29}
                    r={0.7}
                    fill={theme.colors.notebook.grainDot}
                    fillOpacity={0.03}
                  />
                  <Circle
                    cx={12}
                    cy={28}
                    r={0.5}
                    fill={theme.colors.notebook.grainDot}
                    fillOpacity={0.03}
                  />
                </Pattern>
              )}

              {variant === 'fullNotebook' && (
                <Pattern
                  id={ruledPatternId}
                  width={120}
                  height={lineSpacing}
                  patternUnits="userSpaceOnUse"
                >
                  <Line
                    x1={0}
                    y1={lineSpacing - 0.5}
                    x2={120}
                    y2={lineSpacing - 0.5}
                    stroke={theme.colors.notebook.notebookBlue}
                    strokeWidth={1}
                    strokeOpacity={theme.isDark ? 0.55 : 0.78}
                  />
                </Pattern>
              )}
            </Defs>

            {showGrain && (
              <Rect width="100%" height="100%" fill={`url(#${grainPatternId})`} />
            )}

            {variant === 'fullNotebook' && (
              <>
                <Rect
                  width="100%"
                  height="100%"
                  fill={`url(#${ruledPatternId})`}
                />
                <Line
                  x1={marginLeft}
                  y1={0}
                  x2={marginLeft}
                  y2="100%"
                  stroke={theme.colors.notebook.marginPink}
                  strokeWidth={1.5}
                  strokeOpacity={theme.isDark ? 0.65 : 0.85}
                />
              </>
            )}
          </Svg>
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
