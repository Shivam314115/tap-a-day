import React from 'react';
import { Animated, View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { useEntranceAnimation } from '@/src/animation';

export interface PaperSurfaceProps {
  children: React.ReactNode;
  raised?: boolean;
  shadowLevel?: 'none' | 'paper' | 'raised' | 'polaroid';
  bordered?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function PaperSurface({
  children,
  raised = false,
  shadowLevel = 'paper',
  bordered = true,
  style,
}: PaperSurfaceProps) {
  const theme = useTheme();
  const shadowStyle =
    shadowLevel === 'none' ? undefined : theme.shadows[shadowLevel];

  return (
    <View
      style={[
        styles.surface,
        {
          backgroundColor: raised
            ? theme.colors.surfaceVariant
            : theme.colors.surface,
          borderColor: theme.colors.outline,
          borderWidth: bordered ? 1 : 0,
          borderRadius: theme.radii.sm,
        },
        shadowStyle,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export interface PaperCardProps {
  children: React.ReactNode;
  style?: ViewStyle;
}

export function PaperCard({ children, style }: PaperCardProps) {
  const theme = useTheme();

  return (
    <PaperSurface
      shadowLevel="paper"
      style={{
        padding: theme.spacing.lg,
        ...style,
      }}
    >
      {children}
    </PaperSurface>
  );
}

export interface PaperNoteProps {
  children: React.ReactNode;
  withTape?: boolean;
  accentEdge?: 'pink' | 'violet' | 'highlight' | 'none';
  style?: ViewStyle;
}

export function PaperNote({
  children,
  withTape = true,
  accentEdge = 'pink',
  style,
}: PaperNoteProps) {
  const theme = useTheme();

  const edgeColor =
    accentEdge === 'pink'
      ? theme.colors.notebook.marginPink
      : accentEdge === 'violet'
        ? theme.colors.notebook.violet
        : accentEdge === 'highlight'
          ? theme.colors.notebook.highlight
          : 'transparent';

  return (
    <View
      style={[
        styles.noteWrapper,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.outline,
          borderRadius: theme.radii.sm,
        },
        theme.shadows.raised,
        style,
      ]}
    >
      {withTape && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={[
            styles.washiTape,
            {
              backgroundColor: theme.colors.notebook.tapePeach,
              borderColor: theme.colors.outline,
            },
          ]}
        />
      )}
      {accentEdge !== 'none' && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={[styles.leftEdgeAccent, { backgroundColor: edgeColor }]}
        />
      )}
      <View style={styles.noteContent}>{children}</View>
    </View>
  );
}

export interface PaperDividerProps {
  ornamental?: boolean;
  style?: ViewStyle;
}

export function PaperDivider({ ornamental = false, style }: PaperDividerProps) {
  const theme = useTheme();

  if (ornamental) {
    return (
      <View style={[styles.ornamentalRow, style]}>
        <View
          style={[
            styles.ruleLine,
            { backgroundColor: theme.colors.notebook.notebookBlue },
          ]}
        />
        <Text
          style={[
            styles.ornamentMark,
            { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
          ]}
        >
          • • •
        </Text>
        <View
          style={[
            styles.ruleLine,
            { backgroundColor: theme.colors.notebook.notebookBlue },
          ]}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.simpleRule,
        { backgroundColor: theme.colors.notebook.notebookBlue },
        style,
      ]}
    />
  );
}

export interface HandDrawnHighlightProps {
  label?: string;
  size?: 'sm' | 'md';
  style?: ViewStyle;
}

export function HandDrawnHighlight({
  label = 'Highlight',
  size = 'sm',
  style,
}: HandDrawnHighlightProps) {
  const theme = useTheme();
  const isSmall = size === 'sm';
  const revealStyle = useEntranceAnimation({
    translateY: 0,
    fromScale: 0.9,
    duration: theme.motion.duration.normal,
  });

  return (
    <Animated.View
      style={[
        styles.highlightBadge,
        {
          backgroundColor: theme.colors.notebook.highlight,
          borderColor: theme.colors.inkOutline,
          borderRadius: theme.radii.sm,
          paddingHorizontal: isSmall ? theme.spacing.sm : theme.spacing.md,
          paddingVertical: isSmall ? 3 : 5,
        },
        revealStyle,
        style,
      ]}
    >
      <Ionicons
        name="star"
        size={isSmall ? 11 : 14}
        color={theme.colors.notebook.highlightInk}
      />
      <Text
        style={[
          styles.highlightLabel,
          {
            color: theme.colors.notebook.highlightInk,
            fontFamily: theme.fonts.uiSemiBold,
            fontSize: isSmall ? 11 : 12,
          },
        ]}
      >
        {label}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  surface: {
    position: 'relative',
  },
  noteWrapper: {
    borderWidth: 1,
    position: 'relative',
    overflow: 'visible',
  },
  washiTape: {
    position: 'absolute',
    top: -8,
    alignSelf: 'center',
    width: 64,
    height: 16,
    opacity: 0.85,
    borderWidth: 0.5,
    transform: [{ rotate: '-1.5deg' }],
    zIndex: 2,
  },
  leftEdgeAccent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    zIndex: 1,
  },
  noteContent: {
    padding: 18,
  },
  simpleRule: {
    height: 1,
    width: '100%',
    marginVertical: 12,
  },
  ornamentalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 16,
  },
  ruleLine: {
    flex: 1,
    height: 1,
  },
  ornamentMark: {
    fontSize: 11,
    letterSpacing: 3,
  },
  highlightBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  highlightLabel: {
    letterSpacing: 0.3,
  },
});
