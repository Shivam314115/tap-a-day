import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { haptics } from '@/src/platform/haptics';

export type EditorMode = 'write' | 'arrange' | 'draw';

export interface EditorModeSegmentedControlProps {
  mode: EditorMode;
  onSelectMode: (mode: EditorMode) => void;
  disabled?: boolean;
  drawEnabled?: boolean;
}

const SEGMENTS: {
  id: EditorMode;
  label: string;
  accessibilityLabel: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'write', label: 'Write', accessibilityLabel: 'Write mode', icon: 'pencil-outline' },
  { id: 'arrange', label: 'Scrapbook', accessibilityLabel: 'Scrapbook mode', icon: 'images-outline' },
  { id: 'draw', label: 'Draw', accessibilityLabel: 'Draw mode', icon: 'brush-outline' },
];

export function EditorModeSegmentedControl({
  mode,
  onSelectMode,
  disabled = false,
  drawEnabled = true,
}: EditorModeSegmentedControlProps) {
  const theme = useTheme();
  const visibleSegments = drawEnabled ? SEGMENTS : SEGMENTS.filter((s) => s.id !== 'draw');

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: theme.colors.surface,
          borderBottomColor: theme.colors.outline,
        },
      ]}
    >
      <View
        style={[
          styles.track,
          {
            backgroundColor: theme.colors.background,
            borderColor: theme.colors.outline,
            borderRadius: theme.radii.full,
          },
        ]}
      >
        {visibleSegments.map((seg) => {
          const active = mode === seg.id;
          return (
            <Pressable
              key={seg.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active, disabled }}
              accessibilityLabel={seg.accessibilityLabel}
              disabled={disabled}
              onPress={() => {
                if (seg.id !== mode) {
                  haptics.selection();
                  onSelectMode(seg.id);
                }
              }}
              style={[
                styles.segment,
                active && {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.full,
                },
              ]}
            >
              <Ionicons
                name={seg.icon}
                size={14}
                color={active ? theme.colors.onPrimary : theme.colors.onSurfaceMuted}
              />
              <Text
                style={[
                  styles.label,
                  {
                    color: active ? theme.colors.onPrimary : theme.colors.onSurface,
                    fontFamily: active ? theme.fonts.uiBold : theme.fonts.uiMedium,
                  },
                ]}
              >
                {seg.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  track: {
    flexDirection: 'row',
    padding: 3,
    borderWidth: 1,
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
  },
  label: {
    fontSize: 12,
  },
});
