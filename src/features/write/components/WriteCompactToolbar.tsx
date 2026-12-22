import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AnimatedNotebookEntrance } from '@/src/animation';
import { LiveWritingSuggestion } from '@/src/features/aiActions/journalAiActions';
import {
  InkColorId,
  JournalFontId,
  JournalFontOption,
  PenTipId,
  PenTipOption,
  useTheme,
} from '@/src/theme';

export interface WriteCompactToolbarProps {
  isPenTrayOpen: boolean;
  onTogglePenTray: () => void;
  isMediaMenuOpen: boolean;
  onToggleMediaMenu: () => void;
  isSparkOpen: boolean;
  onToggleSpark: () => void;
  liveSpark: LiveWritingSuggestion | null;
  onApplySparkContinuation: (continuation: string) => void;
  onAddSparkTags: (tags: string[]) => void;
  onDismissSpark: () => void;
  fontOptions: JournalFontOption[];
  selectedFontId: JournalFontId;
  onSelectFont: (id: JournalFontId) => void;
  penTipOptions: PenTipOption[];
  selectedPenTipId: PenTipId;
  selectedPenTipLabel: string;
  onSelectPenTip: (id: PenTipId) => void;
  inkColorOptions: { id: InkColorId; label: string }[];
  selectedInkColorId: InkColorId;
  activeInkColorHex: string;
  onSelectInkColor: (id: InkColorId) => void;
  activeBold: boolean;
  onToggleBold: () => void;
  activeItalic: boolean;
  onToggleItalic: () => void;
  autoFormatEnabled: boolean;
  onToggleAutoFormat: () => void;
  isHighlight: boolean;
  onToggleHighlight: () => void;
  showChecklist: boolean;
  onToggleChecklist: () => void;
  onAddPhoto: () => void;
  onAddVideo: () => void;
  onAddVoice: () => void;
  onAddPlace: () => void;
  onFormatBulletList: () => void;
  onFormatQuote: () => void;
}

export function WriteCompactToolbar(props: WriteCompactToolbarProps) {
  const theme = useTheme();

  return (
    <View style={styles.container}>
      {/* Non-stacking AI Spark popover */}
      {props.isSparkOpen && props.liveSpark && (
        <AnimatedNotebookEntrance translateY={4}>
          <View
            style={[
              styles.popoverCard,
              theme.shadows.paper,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.notebook.violet,
                borderRadius: theme.radii.sm,
              },
            ]}
          >
            <View style={styles.sparkHeaderRow}>
              <View style={styles.sparkTitleRow}>
                <Ionicons name="sparkles" size={14} color={theme.colors.notebook.violet} />
                <Text
                  numberOfLines={2}
                  style={{
                    flex: 1,
                    color: theme.colors.onSurface,
                    fontFamily: theme.fonts.uiMedium,
                    fontSize: 12,
                  }}
                >
                  {props.liveSpark.prompt}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss AI suggestion"
                onPress={props.onDismissSpark}
                hitSlop={8}
              >
                <Ionicons name="close" size={15} color={theme.colors.onSurfaceMuted} />
              </Pressable>
            </View>
            <View style={styles.sparkActionsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Insert AI continuation draft"
                onPress={() => props.onApplySparkContinuation(props.liveSpark!.continuation)}
                style={[
                  styles.pillBtn,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.notebook.violet,
                    borderRadius: theme.radii.full,
                  },
                ]}
              >
                <Text
                  style={{
                    color: theme.colors.notebook.violet,
                    fontFamily: theme.fonts.uiSemiBold,
                    fontSize: 11,
                  }}
                >
                  + Continue writing
                </Text>
              </Pressable>
              {props.liveSpark.suggestedTags.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add suggested tags"
                  onPress={() => props.onAddSparkTags(props.liveSpark!.suggestedTags)}
                  style={[
                    styles.pillBtn,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.full,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiMedium,
                      fontSize: 11,
                    }}
                  >
                    + #{props.liveSpark.suggestedTags.slice(0, 2).join(' #')}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </AnimatedNotebookEntrance>
      )}

      {/* Compact + Media & Blocks Popover */}
      {props.isMediaMenuOpen && (
        <AnimatedNotebookEntrance translateY={4}>
          <View
            style={[
              styles.popoverCard,
              theme.shadows.paper,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.sm,
              },
            ]}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalRow}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add Polaroid photo to sheet"
                onPress={props.onAddPhoto}
                style={[styles.mediaChip, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline, borderRadius: theme.radii.sm }]}
              >
                <Ionicons name="image-outline" size={16} color={theme.colors.onSurface} />
                <Text style={[styles.mediaLabel, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium }]}>Photo</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add video clip to sheet"
                onPress={props.onAddVideo}
                style={[styles.mediaChip, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline, borderRadius: theme.radii.sm }]}
              >
                <Ionicons name="videocam-outline" size={16} color={theme.colors.onSurface} />
                <Text style={[styles.mediaLabel, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium }]}>Video</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add voice memo to sheet"
                onPress={props.onAddVoice}
                style={[styles.mediaChip, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline, borderRadius: theme.radii.sm }]}
              >
                <Ionicons name="mic-outline" size={16} color={theme.colors.onSurface} />
                <Text style={[styles.mediaLabel, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium }]}>Voice</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Pin place to sheet"
                onPress={props.onAddPlace}
                style={[styles.mediaChip, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline, borderRadius: theme.radii.sm }]}
              >
                <Ionicons name="location-outline" size={16} color={theme.colors.onSurface} />
                <Text style={[styles.mediaLabel, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium }]}>Place</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Toggle notebook checklist"
                onPress={props.onToggleChecklist}
                style={[
                  styles.mediaChip,
                  {
                    backgroundColor: props.showChecklist ? theme.colors.primary : theme.colors.surface,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                  },
                ]}
              >
                <Ionicons
                  name="checkbox-outline"
                  size={16}
                  color={props.showChecklist ? theme.colors.onPrimary : theme.colors.onSurface}
                />
                <Text
                  style={[
                    styles.mediaLabel,
                    {
                      color: props.showChecklist ? theme.colors.onPrimary : theme.colors.onSurface,
                      fontFamily: theme.fonts.uiMedium,
                    },
                  ]}
                >
                  Checklist
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Format bullet list"
                onPress={props.onFormatBulletList}
                style={[styles.mediaChip, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline, borderRadius: theme.radii.sm }]}
              >
                <Ionicons name="list" size={16} color={theme.colors.onSurface} />
                <Text style={[styles.mediaLabel, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium }]}>List</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Format quote"
                onPress={props.onFormatQuote}
                style={[styles.mediaChip, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline, borderRadius: theme.radii.sm }]}
              >
                <Ionicons name="chatbox-ellipses-outline" size={15} color={theme.colors.onSurface} />
                <Text style={[styles.mediaLabel, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium }]}>Quote</Text>
              </Pressable>
            </ScrollView>
          </View>
        </AnimatedNotebookEntrance>
      )}

      {/* Collapsible Font / Pen / Ink Tray */}
      {props.isPenTrayOpen && (
        <AnimatedNotebookEntrance translateY={4}>
          <View
            style={[
              styles.popoverCard,
              theme.shadows.paper,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.sm,
              },
            ]}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalRow}
            >
              {props.fontOptions.map((fontOpt) => {
                const isSelected = props.selectedFontId === fontOpt.id;
                return (
                  <Pressable
                    key={fontOpt.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${fontOpt.label} font`}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => props.onSelectFont(fontOpt.id)}
                    style={[
                      styles.pillBtn,
                      {
                        backgroundColor: isSelected ? theme.colors.primary : theme.colors.surface,
                        borderColor: isSelected ? theme.colors.inkOutline : theme.colors.outline,
                        borderRadius: theme.radii.full,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: isSelected ? theme.colors.onPrimary : theme.colors.onSurface,
                        fontFamily: fontOpt.fontFamily,
                        fontSize: 13,
                      }}
                    >
                      {fontOpt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalRow}
            >
              {props.penTipOptions.map((tip) => {
                const isSelected = props.selectedPenTipId === tip.id;
                return (
                  <Pressable
                    key={tip.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${tip.label} pen`}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => props.onSelectPenTip(tip.id)}
                    style={[
                      styles.pillBtn,
                      {
                        backgroundColor: isSelected ? theme.colors.primary : theme.colors.surface,
                        borderColor: isSelected ? theme.colors.inkOutline : theme.colors.outline,
                        borderRadius: theme.radii.full,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: isSelected ? theme.colors.onPrimary : theme.colors.onSurface,
                        fontFamily: theme.fonts.uiMedium,
                        fontSize: 12,
                      }}
                    >
                      {tip.label}
                    </Text>
                  </Pressable>
                );
              })}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Toggle automatic bold and italic"
                accessibilityState={{ selected: props.autoFormatEnabled }}
                onPress={props.onToggleAutoFormat}
                style={[
                  styles.pillBtn,
                  {
                    backgroundColor: props.autoFormatEnabled
                      ? theme.colors.notebook.highlight
                      : theme.colors.surface,
                    borderColor: props.autoFormatEnabled ? theme.colors.inkOutline : theme.colors.outline,
                    borderRadius: theme.radii.full,
                  },
                ]}
              >
                <Text
                  style={{
                    color: props.autoFormatEnabled
                      ? theme.colors.notebook.highlightInk
                      : theme.colors.onSurfaceMuted,
                    fontFamily: theme.fonts.uiMedium,
                    fontSize: 12,
                  }}
                >
                  Auto B/I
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
        </AnimatedNotebookEntrance>
      )}

      {/* Slim Single-Row Keyboard Accessory Dock */}
      <View style={styles.slimBarRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle pen selection tool"
          onPress={props.onTogglePenTray}
          style={[
            styles.slimPill,
            {
              backgroundColor: props.isPenTrayOpen ? theme.colors.surfaceVariant : theme.colors.background,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>
            Aa · {props.selectedPenTipLabel}
          </Text>
          <View
            style={[
              styles.inkDot,
              {
                backgroundColor: props.activeInkColorHex,
                borderColor: theme.colors.inkOutline,
                borderRadius: theme.radii.full,
              },
            ]}
          />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle bold on word or selection"
          accessibilityState={{ selected: props.activeBold }}
          onPress={props.onToggleBold}
          style={[
            styles.iconSq,
            {
              backgroundColor: props.activeBold ? theme.colors.primary : theme.colors.background,
              borderColor: props.activeBold ? theme.colors.inkOutline : theme.colors.outline,
              borderRadius: theme.radii.sm,
            },
          ]}
        >
          <Text
            style={{
              color: props.activeBold ? theme.colors.onPrimary : theme.colors.onSurface,
              fontFamily: theme.fonts.uiBold,
              fontSize: 13,
            }}
          >
            B
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle italic on word or selection"
          accessibilityState={{ selected: props.activeItalic }}
          onPress={props.onToggleItalic}
          style={[
            styles.iconSq,
            {
              backgroundColor: props.activeItalic ? theme.colors.primary : theme.colors.background,
              borderColor: props.activeItalic ? theme.colors.inkOutline : theme.colors.outline,
              borderRadius: theme.radii.sm,
            },
          ]}
        >
          <Text
            style={{
              color: props.activeItalic ? theme.colors.onPrimary : theme.colors.onSurface,
              fontFamily: theme.fonts.uiMedium,
              fontStyle: 'italic',
              fontSize: 13,
            }}
          >
            I
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open media and block picker"
          accessibilityState={{ expanded: props.isMediaMenuOpen }}
          onPress={props.onToggleMediaMenu}
          style={[
            styles.slimPill,
            {
              backgroundColor: props.isMediaMenuOpen ? theme.colors.primary : theme.colors.background,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.full,
            },
          ]}
        >
          <Ionicons
            name="add"
            size={15}
            color={props.isMediaMenuOpen ? theme.colors.onPrimary : theme.colors.onSurface}
          />
          <Text
            style={{
              color: props.isMediaMenuOpen ? theme.colors.onPrimary : theme.colors.onSurface,
              fontFamily: theme.fonts.uiSemiBold,
              fontSize: 12,
            }}
          >
            Media
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle AI writing spark"
          accessibilityState={{ expanded: props.isSparkOpen }}
          onPress={props.onToggleSpark}
          style={[
            styles.iconSq,
            {
              backgroundColor: props.isSparkOpen ? theme.colors.notebook.violet : theme.colors.background,
              borderColor: props.liveSpark ? theme.colors.notebook.violet : theme.colors.outline,
              borderRadius: theme.radii.sm,
            },
          ]}
        >
          <Ionicons
            name="sparkles-outline"
            size={16}
            color={props.isSparkOpen ? theme.colors.onPrimary : theme.colors.notebook.violet}
          />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={props.isHighlight ? 'Memory highlighted' : 'Mark as highlight'}
          onPress={props.onToggleHighlight}
          style={[
            styles.iconSq,
            {
              backgroundColor: props.isHighlight ? theme.colors.notebook.highlight : theme.colors.background,
              borderColor: props.isHighlight ? theme.colors.inkOutline : theme.colors.outline,
              borderRadius: theme.radii.sm,
            },
          ]}
        >
          <Ionicons
            name={props.isHighlight ? 'star' : 'star-outline'}
            size={16}
            color={props.isHighlight ? theme.colors.notebook.highlightInk : theme.colors.onSurfaceMuted}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  popoverCard: {
    padding: 10,
    borderWidth: 1,
    gap: 8,
  },
  sparkHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sparkTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  sparkActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  horizontalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mediaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    minHeight: 36,
  },
  mediaLabel: {
    fontSize: 12,
  },
  pillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
  },
  inkColorsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inkSwatchOuter: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
  },
  inkSwatchInner: {
    width: '100%',
    height: '100%',
  },
  slimBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  slimPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    minHeight: 36,
    borderWidth: 1,
  },
  inkDot: {
    width: 10,
    height: 10,
    borderWidth: 0.75,
  },
  iconSq: {
    minWidth: 36,
    minHeight: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
});
