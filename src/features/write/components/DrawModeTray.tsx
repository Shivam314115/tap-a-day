import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { InkColorId, PenTipId, useTheme } from '@/src/theme';

export interface DrawModeTrayProps {
  drawingTool: 'pen' | 'eraser';
  selectedPenTipId: PenTipId;
  onSelectPen: () => void;
  onSelectHighlighter: () => void;
  onSelectEraser: () => void;
  inkColorOptions: { id: InkColorId; label: string }[];
  selectedInkColorId: InkColorId;
  onSelectInkColor: (id: InkColorId) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSaveInk: () => void;
  onCancelInk: () => void;
}

export function DrawModeTray(props: DrawModeTrayProps) {
  const theme = useTheme();
  const isHighlighterActive = props.drawingTool === 'pen' && props.selectedPenTipId === 'highlighter';
  const isPenActive = props.drawingTool === 'pen' && props.selectedPenTipId !== 'highlighter';

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Select Pen tool"
          onPress={props.onSelectPen}
          style={[
            styles.pill,
            {
              backgroundColor: isPenActive ? theme.colors.primary : theme.colors.background,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Text
            style={{
              color: isPenActive ? theme.colors.onPrimary : theme.colors.onSurface,
              fontFamily: theme.fonts.uiSemiBold,
              fontSize: 12,
            }}
          >
            Pen
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Select Highlighter tool"
          onPress={props.onSelectHighlighter}
          style={[
            styles.pill,
            {
              backgroundColor: isHighlighterActive
                ? theme.colors.notebook.highlight
                : theme.colors.background,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Text
            style={{
              color: isHighlighterActive ? theme.colors.notebook.highlightInk : theme.colors.onSurface,
              fontFamily: theme.fonts.uiSemiBold,
              fontSize: 12,
            }}
          >
            Highlighter
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Select Eraser tool"
          onPress={props.onSelectEraser}
          style={[
            styles.pill,
            {
              backgroundColor: props.drawingTool === 'eraser' ? theme.colors.primary : theme.colors.background,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Text
            style={{
              color: props.drawingTool === 'eraser' ? theme.colors.onPrimary : theme.colors.onSurface,
              fontFamily: theme.fonts.uiSemiBold,
              fontSize: 12,
            }}
          >
            Eraser
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Undo last stroke"
          disabled={!props.canUndo}
          onPress={props.onUndo}
          style={[
            styles.pill,
            {
              backgroundColor: theme.colors.background,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
              opacity: props.canUndo ? 1 : 0.45,
            },
          ]}
        >
          <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>
            Undo
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Redo stroke"
          disabled={!props.canRedo}
          onPress={props.onRedo}
          style={[
            styles.pill,
            {
              backgroundColor: theme.colors.background,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
              opacity: props.canRedo ? 1 : 0.45,
            },
          ]}
        >
          <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>
            Redo
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Done scribbling"
          onPress={props.onSaveInk}
          style={[
            styles.pill,
            {
              backgroundColor: theme.colors.primary,
              borderColor: theme.colors.inkOutline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>
            Save Ink
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel scribble"
          onPress={props.onCancelInk}
          style={[
            styles.pill,
            {
              backgroundColor: theme.colors.background,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>
            Clear
          </Text>
        </Pressable>
      </ScrollView>

      <View style={styles.inkColorsRow}>
        {props.inkColorOptions.map((colorOpt) => {
          const swatchHex = theme.colors.notebook.inkColors[colorOpt.id];
          const isSelected = props.selectedInkColorId === colorOpt.id;
          return (
            <Pressable
              key={colorOpt.id}
              accessibilityRole="button"
              accessibilityLabel={`Select ink color ${colorOpt.label}`}
              accessibilityState={{ selected: isSelected }}
              onPress={() => props.onSelectInkColor(colorOpt.id)}
              style={[
                styles.inkSwatchOuter,
                {
                  borderColor: isSelected ? theme.colors.primary : theme.colors.outline,
                  borderWidth: isSelected ? 2 : 1,
                  borderRadius: theme.radii.full,
                },
              ]}
            >
              <View
                style={[
                  styles.inkSwatchInner,
                  { backgroundColor: swatchHex, borderRadius: theme.radii.full },
                ]}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pill: {
    paddingHorizontal: 12,
    minHeight: 34,
    justifyContent: 'center',
    borderWidth: 1,
  },
  inkColorsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inkSwatchOuter: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
  },
  inkSwatchInner: {
    width: '100%',
    height: '100%',
  },
});
