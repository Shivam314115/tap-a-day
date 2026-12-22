import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isFeatureEnabled } from '@/src/config/features';
import { useTheme } from '@/src/theme';

export interface ArrangeModeTrayProps {
  hasCanvasItems: boolean;
  canUndoTidy: boolean;
  isPlacingNote: boolean;
  hasScrapbookSpread: boolean;
  onGenerateScrapbook: () => void;
  onAddStickerCutout: () => void;
  onAddFloatingNote: () => void;
  onTidyPage: () => void;
  onOpenTemplates: () => void;
  onOpenRelated: () => void;
  onOpenAiAssist: () => void;
}

export function ArrangeModeTray(props: ArrangeModeTrayProps) {
  const theme = useTheme();

  return (
    <View style={styles.container}>
      <Text style={[styles.hint, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
        Drag Polaroids, cards &amp; notes freely across the sheet. Pinch with two fingers to zoom.
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Generate unique AI scrapbook layout"
          onPress={props.onGenerateScrapbook}
          style={[
            styles.pill,
            {
              backgroundColor: props.hasScrapbookSpread
                ? theme.colors.notebook.highlight
                : theme.colors.background,
              borderColor: theme.colors.notebook.violet,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Ionicons name="color-wand-outline" size={15} color={theme.colors.notebook.violet} />
          <Text style={[styles.label, { color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiSemiBold }]}>
            AI Scrapbook
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add floating note anywhere"
          onPress={props.onAddFloatingNote}
          style={[
            styles.pill,
            {
              backgroundColor: props.isPlacingNote ? theme.colors.primary : theme.colors.background,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Ionicons
            name="document-text-outline"
            size={15}
            color={props.isPlacingNote ? theme.colors.onPrimary : theme.colors.onSurface}
          />
          <Text
            style={[
              styles.label,
              {
                color: props.isPlacingNote ? theme.colors.onPrimary : theme.colors.onSurface,
                fontFamily: theme.fonts.uiMedium,
              },
            ]}
          >
            Write Anywhere
          </Text>
        </Pressable>

        {isFeatureEnabled('stickerCutouts') && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create sticker cutout from photo"
            onPress={props.onAddStickerCutout}
            style={[
              styles.pill,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Ionicons name="cut-outline" size={15} color={theme.colors.notebook.violet} />
            <Text style={[styles.label, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium }]}>
              Stickers
            </Text>
          </Pressable>
        )}

        {props.hasCanvasItems && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={props.canUndoTidy ? 'Undo tidy page' : 'Tidy page'}
            testID={props.canUndoTidy ? 'undo-tidy-page' : 'tidy-page'}
            onPress={props.onTidyPage}
            style={[
              styles.pill,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Ionicons
              name={props.canUndoTidy ? 'arrow-undo-outline' : 'grid-outline'}
              size={15}
              color={theme.colors.notebook.violet}
            />
            <Text style={[styles.label, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium }]}>
              {props.canUndoTidy ? 'Undo Tidy' : 'Tidy Page'}
            </Text>
          </Pressable>
        )}

        {isFeatureEnabled('templatesAndFocus') && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open day templates"
            onPress={props.onOpenTemplates}
            style={[
              styles.pill,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Ionicons name="copy-outline" size={15} color={theme.colors.onSurface} />
            <Text style={[styles.label, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium }]}>
              Templates
            </Text>
          </Pressable>
        )}

        {isFeatureEnabled('echoes') && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open related memories"
            onPress={props.onOpenRelated}
            style={[
              styles.pill,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Ionicons name="albums-outline" size={15} color={theme.colors.primary} />
            <Text style={[styles.label, { color: theme.colors.primary, fontFamily: theme.fonts.uiMedium }]}>
              Related
            </Text>
          </Pressable>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open local AI writing tools"
          onPress={props.onOpenAiAssist}
          style={[
            styles.pill,
            {
              backgroundColor: theme.colors.background,
              borderColor: theme.colors.notebook.violet,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Ionicons name="sparkles-outline" size={15} color={theme.colors.notebook.violet} />
          <Text style={[styles.label, { color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiMedium }]}>
            AI Assist
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  hint: {
    fontSize: 11,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    minHeight: 36,
    borderWidth: 1,
  },
  label: {
    fontSize: 12,
  },
});
