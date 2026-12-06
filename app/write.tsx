import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  ScrollView,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import {
  useTheme,
  useJournalFont,
  MoodType,
  NOTEBOOK_LINE_HEIGHT,
} from '@/src/theme';
import {
  MoodChip,
  NotebookBackground,
  PaperNote,
  HandDrawnHighlight,
} from '@/src/components';
import { draftRepository } from '@/src/features/drafts/draftRepository';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { crypto } from '@/src/platform/crypto';
import { useAuthStore } from '@/src/features/auth';
import { isMemoryDateLocked } from '@/src/utils/dateLimits';

const MOODS: MoodType[] = [
  'happy',
  'calm',
  'excited',
  'grateful',
  'tired',
  'sad',
  'anxious',
  'loved',
];

export default function WriteScreen({
  autosaveDebounceMs = process.env.NODE_ENV === 'test' ? 0 : 400,
}: {
  autosaveDebounceMs?: number;
} = {}) {
  const theme = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string; prompt?: string }>();
  const { user } = useAuthStore();
  const journalFont = useJournalFont();

  const selectedDate = params.date || format(new Date(), 'yyyy-MM-dd');
  const initialPrompt = params.prompt || null;
  const isLocked = isMemoryDateLocked(selectedDate);

  const [title, setTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const [selectedMood, setSelectedMood] = useState<MoodType | null>(null);
  const [isHighlight, setIsHighlight] = useState(false);
  const [promptBanner, setPromptBanner] = useState<string | null>(initialPrompt);
  const [draftStatus, setDraftStatus] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isPenTrayOpen, setIsPenTrayOpen] = useState(true);
  const [selection, setSelection] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });

  const bodyInputRef = useRef<any>(null);
  const isInitialLoadRef = useRef(true);
  const autosaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (autosaveTimeoutRef.current) {
        clearTimeout(autosaveTimeoutRef.current);
      }
    };
  }, []);

  // Restore draft or existing memory on mount
  useEffect(() => {
    let isMounted = true;

    async function restoreExistingData() {
      try {
        const draft = await draftRepository.getDraftByDate(selectedDate);
        if (draft && isMounted) {
          if (draft.title) setTitle(draft.title);
          if (draft.text_content) setTextContent(draft.text_content);
          if (draft.mood) setSelectedMood(draft.mood as MoodType);
          setIsHighlight(draft.is_highlight);
          setDraftStatus('Draft restored');
          isInitialLoadRef.current = false;
          return;
        }

        const memory = await localMemoryRepository.getMemoryByDate(selectedDate);
        if (memory && isMounted) {
          if (memory.title) setTitle(memory.title);
          if (memory.mood) setSelectedMood(memory.mood as MoodType);
          setIsHighlight(memory.is_highlight);

          const items = await localMemoryRepository.getItemsByMemoryId(memory.id);
          const textItem = items.find((i) => i.item_type === 'text');
          if (textItem?.text_content) {
            setTextContent(textItem.text_content);
          }
        }
      } finally {
        isInitialLoadRef.current = false;
      }
    }

    void restoreExistingData();

    return () => {
      isMounted = false;
      if (autosaveTimeoutRef.current) {
        clearTimeout(autosaveTimeoutRef.current);
      }
    };
  }, [selectedDate]);

  // Autosave draft on content change
  const triggerAutosave = useCallback(() => {
    if (isInitialLoadRef.current || isLocked) return;

    if (autosaveTimeoutRef.current) {
      clearTimeout(autosaveTimeoutRef.current);
      autosaveTimeoutRef.current = null;
    }

    const executeSave = async () => {
      if (!isMountedRef.current) return;

      if (!title.trim() && !textContent.trim() && !selectedMood && !isHighlight) {
        return;
      }

      try {
        await draftRepository.saveDraft({
          id: `draft_${selectedDate}`,
          date: selectedDate,
          title: title.trim() || null,
          mood: selectedMood || null,
          text_content: textContent || null,
          is_highlight: isHighlight,
          updated_at: new Date().toISOString(),
        });
        if (isMountedRef.current) {
          setDraftStatus('Draft autosaved');
        }
      } catch {
        // Gracefully ignore autosave errors
      }
    };

    if (autosaveDebounceMs <= 0) {
      void executeSave();
    } else {
      autosaveTimeoutRef.current = setTimeout(executeSave, autosaveDebounceMs);
    }
  }, [selectedDate, title, textContent, selectedMood, isHighlight, autosaveDebounceMs, isLocked]);

  useEffect(() => {
    triggerAutosave();
    return () => {
      if (autosaveTimeoutRef.current) {
        clearTimeout(autosaveTimeoutRef.current);
      }
    };
  }, [triggerAutosave]);

  const applyListOrQuote = (prefix: string) => {
    const { start, end } = selection;
    const selectedText = textContent.substring(start, end);
    const replacement = selectedText ? `${prefix}${selectedText}` : prefix;

    const newText =
      textContent.substring(0, start) +
      replacement +
      textContent.substring(end);

    setTextContent(newText);

    const newCursor = start + prefix.length + selectedText.length;
    bodyInputRef.current?.setNativeProps({
      selection: { start: newCursor, end: newCursor },
    });
  };

  const handleSave = async () => {
    if (isLocked) {
      Alert.alert(
        'Memory Locked',
        'Memories older than 30 days are locked and cannot be edited.',
      );
      return;
    }

    if (!selectedMood && !title.trim() && !textContent.trim()) {
      Alert.alert(
        'Empty Memory',
        'Please select a mood or write something before saving.',
      );
      return;
    }

    setIsSaving(true);

    try {
      const existingMem = await localMemoryRepository.getMemoryByDate(selectedDate);
      const memoryId = existingMem?.id || crypto.generateUUID();
      const now = new Date().toISOString();

      const memoryRecord: LocalMemory = {
        id: memoryId,
        owner_id: user?.id || 'offline_user',
        date: selectedDate,
        title: title.trim() || null,
        mood: selectedMood || null,
        place_name: existingMem?.place_name || null,
        latitude: existingMem?.latitude ?? null,
        longitude: existingMem?.longitude ?? null,
        is_highlight: isHighlight,
        sync_status: 'pending_insert',
        created_at: existingMem?.created_at || now,
        updated_at: now,
      };

      await localMemoryRepository.saveMemory(memoryRecord);

      await syncQueueRepository.enqueue({
        entity_type: 'memory',
        entity_id: memoryId,
        operation: existingMem ? 'update' : 'insert',
        payload: JSON.stringify(memoryRecord),
      });

      if (textContent.trim()) {
        const existingItems = existingMem
          ? await localMemoryRepository.getItemsByMemoryId(existingMem.id)
          : [];
        const existingTextItem = existingItems.find((i) => i.item_type === 'text');

        const itemId = existingTextItem?.id || crypto.generateUUID();
        const itemRecord: LocalMemoryItem = {
          id: itemId,
          memory_id: memoryId,
          item_type: 'text',
          text_content: textContent.trim(),
          media_path: null,
          latitude: null,
          longitude: null,
          place_name: null,
          order_index: 0,
          sync_status: 'pending_insert',
          created_at: existingTextItem?.created_at || now,
          updated_at: now,
        };

        await localMemoryRepository.saveItem(itemRecord);

        await syncQueueRepository.enqueue({
          entity_type: 'memory_item',
          entity_id: itemId,
          operation: existingTextItem ? 'update' : 'insert',
          payload: JSON.stringify(itemRecord),
        });
      }

      await draftRepository.deleteDraft(selectedDate);
      void syncWorker.triggerSync();
      router.back();
    } catch {
      Alert.alert('Save Error', 'Failed to save memory. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const formattedDate = format(parseISO(selectedDate), 'EEEE, MMMM d, yyyy');

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top Navigation Bar */}
        <View
          style={[
            styles.topBar,
            {
              backgroundColor: theme.colors.surface,
              borderBottomColor: theme.colors.outline,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel and go back"
            onPress={() => router.back()}
            style={styles.navButton}
          >
            <Ionicons name="close" size={24} color={theme.colors.onSurface} />
          </Pressable>

          <View style={styles.topBarCenter}>
            <Text
              style={[
                styles.dateTitle,
                {
                  color: theme.colors.onSurface,
                  fontFamily: theme.fonts.handwrittenNeat,
                },
              ]}
              numberOfLines={1}
            >
              {formattedDate}
            </Text>
            {draftStatus && (
              <Text
                style={[
                  styles.draftStatusText,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                {draftStatus}
              </Text>
            )}
          </View>

          <View style={styles.topRightActions}>
            {!isLocked && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  isHighlight ? 'Memory highlighted' : 'Mark as highlight'
                }
                onPress={() => setIsHighlight(!isHighlight)}
                style={styles.highlightIconBtn}
              >
                {isHighlight ? (
                  <HandDrawnHighlight label="Starred" size="sm" />
                ) : (
                  <Ionicons
                    name="star-outline"
                    size={22}
                    color={theme.colors.onSurfaceMuted}
                  />
                )}
              </Pressable>
            )}

            {isLocked ? (
              <View style={styles.lockedBadge}>
                <Ionicons name="lock-closed" size={16} color={theme.colors.onSurfaceMuted} />
                <Text
                  style={[
                    styles.lockedBadgeText,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  Locked
                </Text>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save memory"
                onPress={handleSave}
                disabled={isSaving}
                style={({ pressed }) => [
                  styles.saveButton,
                  theme.shadows.paper,
                  {
                    backgroundColor: theme.colors.primary,
                    borderColor: theme.colors.inkOutline,
                    borderRadius: theme.radii.sm,
                    opacity: pressed || isSaving ? 0.75 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.saveButtonText,
                    { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Save
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {isLocked && (
          <View
            style={[
              styles.lockedBanner,
              {
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.sm,
              },
            ]}
          >
            <Ionicons name="lock-closed" size={16} color={theme.colors.onSurfaceMuted} />
            <Text
              style={[
                styles.lockedBannerText,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Memories older than 30 days are locked and read-only.
            </Text>
          </View>
        )}

        {/* The Scrollable Notebook Page itself */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollOuterContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <NotebookBackground
            variant="fullNotebook"
            marginLeft={34}
            style={styles.notebookPage}
          >
            <View style={styles.pageContent}>
              {/* Clean Sticky Note (no sparkle, no "Prompt" heading) */}
              {promptBanner && (
                <PaperNote withTape accentEdge="pink" style={styles.promptBannerWrapper}>
                  <View style={styles.promptBannerRow}>
                    <Text
                      style={[
                        styles.promptBannerText,
                        {
                          color: theme.colors.onSurface,
                          fontFamily: theme.fonts.handwritten,
                        },
                      ]}
                    >
                      &ldquo;{promptBanner}&rdquo;
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Dismiss prompt banner"
                      onPress={() => setPromptBanner(null)}
                      style={styles.dismissPromptButton}
                    >
                      <Ionicons
                        name="close"
                        size={16}
                        color={theme.colors.onSurfaceMuted}
                      />
                    </Pressable>
                  </View>
                </PaperNote>
              )}

              {/* Pen Selection Tool & Ink Color Tray (replaces Bold/Italic/Heading) */}
              {!isLocked && (
                <View style={styles.penBarContainer}>
                  <View style={styles.penBarHeaderRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Toggle pen selection tool"
                      onPress={() => setIsPenTrayOpen(!isPenTrayOpen)}
                      style={({ pressed }) => [
                        styles.penToolToggle,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.full,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      <Ionicons
                        name="pencil"
                        size={14}
                        color={journalFont.inkColor}
                      />
                      <Text
                        style={[
                          styles.penToolLabel,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        Pen · {journalFont.penTip.label}
                      </Text>
                      <View
                        style={[
                          styles.activeInkPreviewDot,
                          {
                            backgroundColor: journalFont.inkColor,
                            borderColor: theme.colors.inkOutline,
                            borderRadius: theme.radii.full,
                          },
                        ]}
                      />
                    </Pressable>

                    <View style={styles.listQuoteGroup}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Format bullet list"
                        onPress={() => applyListOrQuote('- ')}
                        style={[
                          styles.miniToolBtn,
                          {
                            backgroundColor: theme.colors.surface,
                            borderColor: theme.colors.outline,
                            borderRadius: theme.radii.sm,
                          },
                        ]}
                      >
                        <Ionicons name="list" size={16} color={theme.colors.onSurface} />
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Format quote"
                        onPress={() => applyListOrQuote('> ')}
                        style={[
                          styles.miniToolBtn,
                          {
                            backgroundColor: theme.colors.surface,
                            borderColor: theme.colors.outline,
                            borderRadius: theme.radii.sm,
                          },
                        ]}
                      >
                        <Ionicons
                          name="chatbox-ellipses-outline"
                          size={15}
                          color={theme.colors.onSurface}
                        />
                      </Pressable>
                    </View>
                  </View>

                  {isPenTrayOpen && (
                    <View
                      style={[
                        styles.penTray,
                        theme.shadows.paper,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
                        },
                      ]}
                    >
                      {/* Pen Tips */}
                      <View style={styles.penTipsRow}>
                        {journalFont.penTipOptions.map((tip) => {
                          const isSelected = journalFont.penTipId === tip.id;
                          return (
                            <Pressable
                              key={tip.id}
                              accessibilityRole="button"
                              accessibilityLabel={`Select ${tip.label} pen`}
                              accessibilityState={{ selected: isSelected }}
                              onPress={() => void journalFont.setPenTip(tip.id)}
                              style={[
                                styles.penTipPill,
                                {
                                  backgroundColor: isSelected
                                    ? theme.colors.primary
                                    : theme.colors.background,
                                  borderColor: isSelected
                                    ? theme.colors.inkOutline
                                    : theme.colors.outline,
                                  borderRadius: theme.radii.full,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.penTipText,
                                  {
                                    color: isSelected
                                      ? theme.colors.onPrimary
                                      : theme.colors.onSurface,
                                    fontFamily: theme.fonts.uiMedium,
                                  },
                                ]}
                              >
                                {tip.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      {/* Ink Color Swatches */}
                      <View style={styles.inkColorsRow}>
                        {journalFont.inkColorOptions.map((colorOpt) => {
                          const swatchHex =
                            theme.colors.notebook.inkColors[colorOpt.id];
                          const isSelected = journalFont.inkColorId === colorOpt.id;
                          return (
                            <Pressable
                              key={colorOpt.id}
                              accessibilityRole="button"
                              accessibilityLabel={`Select ink color ${colorOpt.label}`}
                              accessibilityState={{ selected: isSelected }}
                              onPress={() => void journalFont.setInkColor(colorOpt.id)}
                              style={[
                                styles.inkSwatchOuter,
                                {
                                  borderColor: isSelected
                                    ? theme.colors.primary
                                    : theme.colors.outline,
                                  borderWidth: isSelected ? 2 : 1,
                                  borderRadius: theme.radii.full,
                                },
                              ]}
                            >
                              <View
                                style={[
                                  styles.inkSwatchInner,
                                  {
                                    backgroundColor: swatchHex,
                                    borderRadius: theme.radii.full,
                                  },
                                ]}
                              />
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  )}
                </View>
              )}

              {/* Title Input aligned to ruled lines */}
              <TextInput
                style={[
                  styles.titleInput,
                  {
                    color: journalFont.inkColor,
                    fontFamily: journalFont.fontFamily,
                    borderBottomColor: theme.colors.notebook.notebookBlue,
                  },
                ]}
                placeholder="Title (optional)"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                value={title}
                onChangeText={setTitle}
                maxLength={100}
                returnKeyType="next"
                editable={!isLocked}
              />

              {/* Multiline Body Editor aligned strictly to 28dp horizontal lines */}
              <TextInput
                ref={bodyInputRef}
                style={[
                  styles.bodyInput,
                  {
                    color: journalFont.inkColor,
                    fontFamily: journalFont.fontFamily,
                    fontSize: journalFont.fontSize,
                    lineHeight: NOTEBOOK_LINE_HEIGHT,
                    letterSpacing: journalFont.penTip.letterSpacing,
                  },
                ]}
                placeholder="What happened today? Write your memories, reflections, or moments worth holding onto..."
                placeholderTextColor={theme.colors.onSurfaceMuted}
                value={textContent}
                onChangeText={setTextContent}
                onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
                multiline
                scrollEnabled={false}
                textAlignVertical="top"
                editable={!isLocked}
              />

              {/* Mood Selection positioned cleanly at the foot of the notebook page */}
              <View
                style={[
                  styles.moodFooterSection,
                  { borderTopColor: theme.colors.notebook.notebookBlue },
                ]}
              >
                <Text
                  style={[
                    styles.moodQuestionText,
                    {
                      color: theme.colors.onSurface,
                      fontFamily: theme.fonts.handwrittenNeat,
                    },
                  ]}
                >
                  How do you feel today?
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.moodScroll}
                >
                  {MOODS.map((mood) => (
                    <MoodChip
                      key={mood}
                      mood={mood}
                      isSelected={selectedMood === mood}
                      onPress={() =>
                        !isLocked && setSelectedMood(selectedMood === mood ? null : mood)
                      }
                      style={styles.moodChipSpacing}
                    />
                  ))}
                </ScrollView>
              </View>
            </View>
          </NotebookBackground>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  keyboardAvoid: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  navButton: {
    padding: 8,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarCenter: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: 6,
  },
  dateTitle: {
    fontSize: 17,
    lineHeight: 22,
  },
  draftStatusText: {
    fontSize: 11,
    marginTop: 1,
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  highlightIconBtn: {
    padding: 6,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  lockedBadgeText: {
    fontSize: 13,
  },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginVertical: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
  lockedBannerText: {
    fontSize: 13,
    flex: 1,
  },
  saveButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
  },
  saveButtonText: {
    fontSize: 14,
  },
  scrollView: {
    flex: 1,
  },
  scrollOuterContent: {
    flexGrow: 1,
  },
  notebookPage: {
    flexGrow: 1,
  },
  pageContent: {
    paddingLeft: 46, // Past vertical pink margin line
    paddingRight: 18,
    paddingTop: 22,
    paddingBottom: 48,
    flexGrow: 1,
  },
  promptBannerWrapper: {
    marginBottom: 18,
  },
  promptBannerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  promptBannerText: {
    flex: 1,
    fontSize: 18,
    lineHeight: 26,
  },
  dismissPromptButton: {
    padding: 4,
  },
  penBarContainer: {
    marginBottom: 12,
    gap: 8,
  },
  penBarHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  penToolToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    minHeight: 34,
  },
  penToolLabel: {
    fontSize: 12,
  },
  activeInkPreviewDot: {
    width: 10,
    height: 10,
    borderWidth: 0.75,
  },
  listQuoteGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniToolBtn: {
    width: 34,
    height: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  penTray: {
    padding: 10,
    borderWidth: 1,
    gap: 10,
  },
  penTipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  penTipPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
  },
  penTipText: {
    fontSize: 12,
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
  titleInput: {
    fontSize: 22,
    lineHeight: NOTEBOOK_LINE_HEIGHT,
    height: NOTEBOOK_LINE_HEIGHT * 2,
    paddingTop: 0,
    paddingBottom: 0,
    borderBottomWidth: 1,
    includeFontPadding: false,
  },
  bodyInput: {
    minHeight: NOTEBOOK_LINE_HEIGHT * 8, // 224dp = 8 ruled lines
    paddingTop: 2,
    paddingBottom: 0,
    marginTop: 0,
    includeFontPadding: false,
  },
  moodFooterSection: {
    marginTop: 28,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  moodQuestionText: {
    fontSize: 20,
    lineHeight: 28,
    marginBottom: 8,
  },
  moodScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  moodChipSpacing: {
    marginRight: 6,
  },
});
