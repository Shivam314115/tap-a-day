import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { toQR } from 'toqr';
import { useTheme } from '@/src/theme';

export interface QrCodeSvgProps {
  value: string;
  size?: number;
  accessibilityLabel?: string;
}

/**
 * Pure-JS vector QR code renderer using `toqr` + `react-native-svg`
 * with zero native binary dependencies.
 */
export function QrCodeSvg({
  value,
  size = 188,
  accessibilityLabel = 'Trip invite QR code',
}: QrCodeSvgProps) {
  const theme = useTheme();

  const { moduleCount, pathData } = useMemo(() => {
    const matrix = toQR(value || 'tapaday://trip');
    const count = Math.max(1, Math.round(Math.sqrt(matrix.length)));
    const segments: string[] = [];

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (matrix[r * count + c] === 1) {
          segments.push(`M${c},${r}h1v1h-1z`);
        }
      }
    }
    return {
      moduleCount: count,
      pathData: segments.join(''),
    };
  }, [value]);

  const quietZone = 2;
  const vb = moduleCount + quietZone * 2;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.frame,
        {
          backgroundColor: theme.colors.notebook.paper,
          borderColor: theme.colors.outline,
          borderRadius: theme.radii.sm,
        },
      ]}
    >
      <Svg
        width={size}
        height={size}
        viewBox={`-${quietZone} -${quietZone} ${vb} ${vb}`}
      >
        <Rect
          x={-quietZone}
          y={-quietZone}
          width={vb}
          height={vb}
          fill={theme.colors.notebook.paper}
        />
        <Path d={pathData} fill={theme.colors.notebook.ink} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    padding: 12,
    borderWidth: 1,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
