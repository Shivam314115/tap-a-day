import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/src/theme';
import { useReducedMotion } from '@/src/animation';
import { PaperSurface, PaywallGate } from '@/src/components';
import { LocalCollection } from '@/src/features/organization/organizationRepository';
import {
  BespokeArtDirection,
  generateAndShareCollectionScrapbook,
  planCollectionScrapbook,
  renderCollectionScrapbook,
  SCRAPBOOK_VIBE_PRESETS,
  ScrapbookGenerationStage,
  ScrapbookPlanResult,
} from './collectionScrapbookService';

export interface ScrapbookStudioModalProps {
  collection: LocalCollection | null;
  onClose: () => void;
}

const SPREAD_KIND_LABELS: Record<string, string> = {
  editorial_collage: 'Editorial Collage',
  quiet_feature: 'Quiet Breather',
  daily_pixel: '90s Pixel Zine',
  vinyl_tracks: 'Indie Vinyl',
  striped_letter: 'Romantic Letter',
  milestone_timeline: 'Timeline',
  postcard_menu: 'Postcards & Menu',
  film_contact_sheet: 'Film Contact Sheet',
};

export function ScrapbookStudioModal({ collection, onClose }: ScrapbookStudioModalProps) {
  const reducedMotion = useReducedMotion();
  return (
    <Modal
      visible={Boolean(collection)}
      transparent
      animationType={reducedMotion ? 'none' : 'fade'}
      onRequestClose={onClose}
    >
      {collection ? (
        <ScrapbookStudioContent
          key={collection.id}
          collection={collection}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}

function ScrapbookStudioContent({
  collection,
  onClose,
}: {
  collection: LocalCollection;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [editionSubtitle, setEditionSubtitle] = useState('');
  const [styleHint, setStyleHint] = useState('');
  const [printBleed, setPrintBleed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [stage, setStage] = useState<ScrapbookGenerationStage | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [planResult, setPlanResult] = useState<ScrapbookPlanResult | null>(null);
  const [draftArt, setDraftArt] = useState<BespokeArtDirection | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleClose = () => {
    abortRef.current?.abort();
    onClose();
  };

  const handlePlanDraft = async () => {
    if (!collection || isBusy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsBusy(true);
    setErrorMsg(null);
    setStage('preparing');
    try {
      const result = await planCollectionScrapbook(collection.id, {
        editionSubtitle: editionSubtitle.trim() || undefined,
        styleHint: styleHint.trim() || undefined,
        printBleed,
        signal: controller.signal,
        onStage: setStage,
      });
      setPlanResult(result);
      setDraftArt(JSON.parse(JSON.stringify(result.artDirection)) as BespokeArtDirection);
    } catch (err: any) {
      if (!controller.signal.aborted) {
        setErrorMsg(err?.message || 'Could not plan collection magazine. Please retry.');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsBusy(false);
      setStage(null);
    }
  };

  const handleRenderDraft = async () => {
    if (!planResult || !draftArt || isBusy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsBusy(true);
    setErrorMsg(null);
    setStage('rendering');
    try {
      const res = await renderCollectionScrapbook(planResult.payload, draftArt, {
        printBleed,
        signal: controller.signal,
        onStage: setStage,
      });
      handleClose();
      Alert.alert(
        'Magazine PDF Ready',
        `Created bespoke magazine (${res.memoryCount} memories, ${res.photoCount} photos).`,
      );
    } catch (err: any) {
      if (!controller.signal.aborted) {
        setErrorMsg(err?.message || 'Could not render magazine PDF. Please retry.');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsBusy(false);
      setStage(null);
    }
  };

  const handleQuickGenerate = async () => {
    if (!collection || isBusy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsBusy(true);
    setErrorMsg(null);
    setStage('preparing');
    try {
      const res = await generateAndShareCollectionScrapbook(collection.id, {
        editionSubtitle: editionSubtitle.trim() || undefined,
        styleHint: styleHint.trim() || undefined,
        printBleed,
        signal: controller.signal,
        onStage: setStage,
      });
      handleClose();
      Alert.alert(
        'Magazine PDF Ready',
        `Created bespoke magazine (${res.memoryCount} memories, ${res.photoCount} photos).`,
      );
    } catch (err: any) {
      if (!controller.signal.aborted) {
        setErrorMsg(err?.message || 'Could not generate collection magazine. Please retry.');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsBusy(false);
      setStage(null);
    }
  };

  const moveSpread = (idx: number, delta: -1 | 1) => {
    if (!draftArt) return;
    const target = idx + delta;
    if (target < 0 || target >= draftArt.spreads.length) return;
    const next = [...draftArt.spreads];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setDraftArt({ ...draftArt, spreads: next });
  };

  const updateSpreadField = (idx: number, key: 'headline' | 'pull_quote', val: string) => {
    if (!draftArt) return;
    const next = draftArt.spreads.map((sp, i) => (i === idx ? { ...sp, [key]: val } : sp));
    setDraftArt({ ...draftArt, spreads: next });
  };

  const isReviewStep = Boolean(planResult && draftArt);
  const captionEntries = Object.entries(draftArt?.photo_captions ?? {});

  return (
      <View style={[styles.modalBackdrop, { backgroundColor: theme.colors.backdrop }]}>
        <PaywallGate feature="bespokeCollectionScrapbook">
          <PaperSurface
            shadowLevel="raised"
            style={[
              styles.modalCard,
              {
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.modalTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  {isReviewStep ? 'Review Magazine Draft' : 'Bespoke AI Magazine'}
                </Text>
                <Text
                  style={[
                    styles.modalSubtitle,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  {collection?.name} ({collection?.memory_count ?? 0} memories)
                </Text>
              </View>
              {isReviewStep && (
                <View
                  style={[
                    styles.engineBadge,
                    {
                      backgroundColor: theme.colors.background,
                      borderColor: theme.colors.outline,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: theme.colors.primary,
                      fontFamily: theme.fonts.uiSemiBold,
                      fontSize: 11,
                    }}
                  >
                    {planResult?.engine.startsWith('frontier') ? 'AI Planned' : 'Offline Draft'}
                  </Text>
                </View>
              )}
            </View>

            <ScrollView
              style={styles.scrollBody}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
            >
              {!isReviewStep ? (
                <>
                  <Text
                    style={[
                      styles.privacyNotice,
                      {
                        color: theme.colors.onSurface,
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.outline,
                        fontFamily: theme.fonts.ui,
                      },
                    ]}
                  >
                    Privacy Notice: Only unsealed photos and notes inside &ldquo;{collection?.name}&rdquo; are processed ephemerally in memory and never retained on the server.
                  </Text>

                  <TextInput
                    accessibilityLabel="Magazine subtitle"
                    value={editionSubtitle}
                    onChangeText={setEditionSubtitle}
                    placeholder="Edition subtitle (optional, e.g. 21st Birthday Issue)"
                    placeholderTextColor={theme.colors.onSurfaceMuted}
                    style={[
                      styles.modalInput,
                      {
                        color: theme.colors.onSurface,
                        borderColor: theme.colors.outline,
                        backgroundColor: theme.colors.background,
                        fontFamily: theme.fonts.ui,
                      },
                    ]}
                  />

                  <Text
                    style={{
                      color: theme.colors.onSurfaceMuted,
                      fontFamily: theme.fonts.uiSemiBold,
                      fontSize: 12,
                    }}
                  >
                    Vibe Presets
                  </Text>
                  <View style={styles.presetWrap}>
                    {SCRAPBOOK_VIBE_PRESETS.map((preset) => {
                      const active = styleHint.trim() === preset.hint;
                      return (
                        <Pressable
                          key={preset.id}
                          accessibilityRole="button"
                          accessibilityLabel={`Vibe preset ${preset.label}`}
                          accessibilityState={{ selected: active }}
                          onPress={() => setStyleHint(preset.hint)}
                          style={({ pressed }) => [
                            styles.presetChip,
                            {
                              backgroundColor: active
                                ? theme.colors.primary
                                : theme.colors.background,
                              borderColor: active ? theme.colors.primary : theme.colors.outline,
                              opacity: pressed ? 0.75 : 1,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? theme.colors.onPrimary : theme.colors.onSurface,
                              fontFamily: theme.fonts.uiSemiBold,
                              fontSize: 12,
                            }}
                          >
                            {preset.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <TextInput
                    accessibilityLabel="Magazine style hint"
                    value={styleHint}
                    onChangeText={setStyleHint}
                    multiline
                    placeholder="Style hint (or pick a Vibe Preset above)"
                    placeholderTextColor={theme.colors.onSurfaceMuted}
                    style={[
                      styles.modalInput,
                      styles.styleInput,
                      {
                        color: theme.colors.onSurface,
                        borderColor: theme.colors.outline,
                        backgroundColor: theme.colors.background,
                        fontFamily: theme.fonts.ui,
                      },
                    ]}
                  />
                </>
              ) : (
                <>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiSemiBold },
                    ]}
                  >
                    Cover Headline
                  </Text>
                  <TextInput
                    accessibilityLabel="Cover headline"
                    value={draftArt?.cover?.masthead_top ?? ''}
                    onChangeText={(val) =>
                      draftArt &&
                      setDraftArt({
                        ...draftArt,
                        cover: { ...(draftArt.cover ?? {}), masthead_top: val },
                      })
                    }
                    style={[
                      styles.modalInput,
                      {
                        color: theme.colors.onSurface,
                        borderColor: theme.colors.outline,
                        backgroundColor: theme.colors.background,
                        fontFamily: theme.fonts.uiBold,
                      },
                    ]}
                  />

                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiSemiBold },
                    ]}
                  >
                    Edition Stamp / Subtitle
                  </Text>
                  <TextInput
                    accessibilityLabel="Cover edition subtitle"
                    value={draftArt?.cover?.edition_stamp ?? ''}
                    onChangeText={(val) =>
                      draftArt &&
                      setDraftArt({
                        ...draftArt,
                        cover: { ...(draftArt.cover ?? {}), edition_stamp: val },
                      })
                    }
                    style={[
                      styles.modalInput,
                      {
                        color: theme.colors.onSurface,
                        borderColor: theme.colors.outline,
                        backgroundColor: theme.colors.background,
                        fontFamily: theme.fonts.ui,
                      },
                    ]}
                  />

                  <Pressable
                    accessibilityRole="switch"
                    accessibilityLabel="Include 3mm print bleed and crop marks"
                    accessibilityState={{ checked: printBleed }}
                    onPress={() => setPrintBleed((v) => !v)}
                    style={[
                      styles.bleedToggle,
                      {
                        borderColor: printBleed ? theme.colors.primary : theme.colors.outline,
                        backgroundColor: theme.colors.background,
                      },
                    ]}
                  >
                    <Ionicons
                      name={printBleed ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={printBleed ? theme.colors.primary : theme.colors.onSurfaceMuted}
                    />
                    <Text
                      style={{
                        color: theme.colors.onSurface,
                        fontFamily: theme.fonts.uiMedium,
                        fontSize: 12,
                        flex: 1,
                      }}
                    >
                      Add 3mm print bleed &amp; crop marks
                    </Text>
                  </Pressable>

                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiSemiBold },
                    ]}
                  >
                    Spreads ({draftArt?.spreads.length ?? 0})
                  </Text>
                  {(draftArt?.spreads ?? []).map((sp, idx) => (
                    <View
                      key={`${idx}-${sp.kind ?? 'spread'}`}
                      style={[
                        styles.spreadCard,
                        {
                          backgroundColor: theme.colors.background,
                          borderColor: theme.colors.outline,
                        },
                      ]}
                    >
                      <View style={styles.spreadTop}>
                        <Text
                          style={{
                            color: theme.colors.primary,
                            fontFamily: theme.fonts.uiSemiBold,
                            fontSize: 11,
                            flex: 1,
                          }}
                        >
                          Spread {idx + 1} · {SPREAD_KIND_LABELS[sp.kind ?? ''] || sp.kind || 'Collage'}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Move spread ${idx + 1} up`}
                          disabled={idx === 0}
                          onPress={() => moveSpread(idx, -1)}
                          style={[styles.reorderBtn, { opacity: idx === 0 ? 0.35 : 1 }]}
                        >
                          <Ionicons name="arrow-up" size={18} color={theme.colors.onSurface} />
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Move spread ${idx + 1} down`}
                          disabled={idx === (draftArt?.spreads.length ?? 1) - 1}
                          onPress={() => moveSpread(idx, 1)}
                          style={[
                            styles.reorderBtn,
                            { opacity: idx === (draftArt?.spreads.length ?? 1) - 1 ? 0.35 : 1 },
                          ]}
                        >
                          <Ionicons name="arrow-down" size={18} color={theme.colors.onSurface} />
                        </Pressable>
                      </View>
                      <TextInput
                        accessibilityLabel={`Spread ${idx + 1} headline`}
                        value={sp.headline ?? ''}
                        onChangeText={(val) => updateSpreadField(idx, 'headline', val)}
                        placeholder="Spread headline"
                        placeholderTextColor={theme.colors.onSurfaceMuted}
                        style={[
                          styles.modalInput,
                          {
                            color: theme.colors.onSurface,
                            borderColor: theme.colors.outline,
                            backgroundColor: theme.colors.surface,
                            fontFamily: theme.fonts.uiSemiBold,
                          },
                        ]}
                      />
                      <TextInput
                        accessibilityLabel={`Spread ${idx + 1} pull quote`}
                        value={sp.pull_quote ?? ''}
                        onChangeText={(val) => updateSpreadField(idx, 'pull_quote', val)}
                        placeholder="Pull quote"
                        placeholderTextColor={theme.colors.onSurfaceMuted}
                        multiline
                        style={[
                          styles.modalInput,
                          {
                            color: theme.colors.onSurface,
                            borderColor: theme.colors.outline,
                            backgroundColor: theme.colors.surface,
                            fontFamily: theme.fonts.ui,
                          },
                        ]}
                      />
                    </View>
                  ))}

                  {captionEntries.length > 0 && (
                    <>
                      <Text
                        style={[
                          styles.fieldLabel,
                          {
                            color: theme.colors.onSurfaceMuted,
                            fontFamily: theme.fonts.uiSemiBold,
                          },
                        ]}
                      >
                        Generated Photo Captions
                      </Text>
                      {captionEntries.map(([photoId, capText], cIdx) => (
                        <TextInput
                          key={photoId}
                          accessibilityLabel={`Photo caption ${cIdx + 1}`}
                          value={capText}
                          onChangeText={(val) =>
                            draftArt &&
                            setDraftArt({
                              ...draftArt,
                              photo_captions: {
                                ...(draftArt.photo_captions ?? {}),
                                [photoId]: val,
                              },
                            })
                          }
                          placeholder={`Caption for photo ${cIdx + 1}`}
                          placeholderTextColor={theme.colors.onSurfaceMuted}
                          style={[
                            styles.modalInput,
                            {
                              color: theme.colors.onSurface,
                              borderColor: theme.colors.outline,
                              backgroundColor: theme.colors.background,
                              fontFamily: theme.fonts.ui,
                            },
                          ]}
                        />
                      ))}
                    </>
                  )}
                </>
              )}
            </ScrollView>

            {stage && (
              <View style={styles.stageRow}>
                <ActivityIndicator size="small" color={theme.colors.primary} />
                <Text
                  style={{
                    color: theme.colors.primary,
                    fontFamily: theme.fonts.uiMedium,
                    fontSize: 12,
                    flex: 1,
                  }}
                >
                  {stage === 'preparing'
                    ? 'Preparing photos & swatches...'
                    : stage === 'designing'
                      ? 'Art Director designing spreads...'
                      : stage === 'rendering'
                        ? 'Rendering print-ready PDF...'
                        : 'Done!'}
                </Text>
              </View>
            )}

            {errorMsg && (
              <View
                style={[
                  styles.privacyNotice,
                  {
                    borderColor: theme.colors.danger,
                    backgroundColor: theme.colors.background,
                  },
                ]}
              >
                <Text
                  style={{
                    color: theme.colors.danger,
                    fontFamily: theme.fonts.uiMedium,
                    fontSize: 12,
                    lineHeight: 17,
                  }}
                >
                  {errorMsg}
                </Text>
              </View>
            )}

            {!isReviewStep ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    errorMsg ? 'Retry magazine draft design' : 'Design and review magazine spreads'
                  }
                  disabled={isBusy}
                  onPress={() => void handlePlanDraft()}
                  style={[
                    styles.modalPrimaryBtn,
                    {
                      backgroundColor: theme.colors.primary,
                      borderRadius: theme.radii.sm,
                      opacity: isBusy ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: theme.colors.onPrimary,
                      fontFamily: theme.fonts.uiBold,
                      fontSize: 14,
                    }}
                  >
                    {isBusy
                      ? 'Designing Draft...'
                      : errorMsg
                        ? 'Retry Draft Design'
                        : 'Design & Review Spreads'}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Quick one-tap generate and share magazine PDF"
                  disabled={isBusy}
                  onPress={() => void handleQuickGenerate()}
                  style={[
                    styles.modalSecondaryBtn,
                    {
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.sm,
                      opacity: isBusy ? 0.5 : 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiSemiBold,
                      fontSize: 13,
                    }}
                  >
                    Quick 1-Tap Generate &amp; Share
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Render Magazine PDF"
                  disabled={isBusy}
                  onPress={() => void handleRenderDraft()}
                  style={[
                    styles.modalPrimaryBtn,
                    {
                      backgroundColor: theme.colors.primary,
                      borderRadius: theme.radii.sm,
                      opacity: isBusy ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: theme.colors.onPrimary,
                      fontFamily: theme.fonts.uiBold,
                      fontSize: 14,
                    }}
                  >
                    {isBusy ? 'Rendering PDF...' : 'Render Magazine PDF'}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back to vibe and subtitle options"
                  disabled={isBusy}
                  onPress={() => {
                    setPlanResult(null);
                    setDraftArt(null);
                    setErrorMsg(null);
                  }}
                  style={[
                    styles.modalSecondaryBtn,
                    {
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.uiMedium,
                      fontSize: 13,
                    }}
                  >
                    Back to Vibe
                  </Text>
                </Pressable>
              </>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel magazine export"
              onPress={handleClose}
              style={styles.modalCancelBtn}
            >
              <Text
                style={{
                  color: theme.colors.onSurfaceMuted,
                  fontFamily: theme.fonts.uiMedium,
                  fontSize: 14,
                }}
              >
                Cancel
              </Text>
            </Pressable>
          </PaperSurface>
        </PaywallGate>
      </View>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: { flex: 1, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 20 },
  modalCard: { borderWidth: 1, padding: 16, gap: 10, maxHeight: '90%' },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalTitle: { fontSize: 18 },
  modalSubtitle: { fontSize: 13 },
  engineBadge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  scrollBody: { maxHeight: 360 },
  scrollContent: { gap: 10, paddingBottom: 4 },
  privacyNotice: { borderWidth: 1, borderRadius: 6, padding: 10, fontSize: 12, lineHeight: 17 },
  modalInput: { minHeight: 44, borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13 },
  styleInput: { minHeight: 64, textAlignVertical: 'top' },
  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 999,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fieldLabel: { fontSize: 12, marginTop: 2 },
  bleedToggle: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  spreadCard: { borderWidth: 1, borderRadius: 8, padding: 10, gap: 8 },
  spreadTop: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reorderBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stageRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalPrimaryBtn: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  modalSecondaryBtn: { minHeight: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  modalCancelBtn: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
