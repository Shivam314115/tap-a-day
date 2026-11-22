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
import { useTheme, MoodType } from '@/src/theme';
import { MoodChip } from '@/src/components';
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
        // 1. Check for draft first (draft has most recent uncommitted edits)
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

        // 2. If no draft, check for existing saved memory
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

  // Autosave draft on content change (debounced in production, immediate in tests)
  const triggerAutosave = useCallback(() => {
    if (isInitialLoadRef.current || isLocked) return;

    if (autosaveTimeoutRef.current) {
      clearTimeout(autosaveTimeoutRef.current);
      autosaveTimeoutRef.current = null;
    }

    const executeSave = async () => {
      if (!isMountedRef.current) return;

      // Don't save empty drafts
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

  // Rich text formatting actions
  const applyFormatting = (prefix: string, suffix = '') => {
    const { start, end } = selection;
    const selectedText = textContent.substring(start, end);

    const replacement = selectedText
      ? `${prefix}${selectedText}${suffix}`
      : `${prefix}${suffix}`;

    const newText =
      textContent.substring(0, start) +
      replacement +
      textContent.substring(end);

    setTextContent(newText);

    // Reposition cursor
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
      // 1. Check if memory already exists for this date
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

      // Save to local memory table
      await localMemoryRepository.saveMemory(memoryRecord);

      // Enqueue memory sync
      await syncQueueRepository.enqueue({
        entity_type: 'memory',
        entity_id: memoryId,
        operation: existingMem ? 'update' : 'insert',
        payload: JSON.stringify(memoryRecord),
      });

      // 2. Save text item if body text provided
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

      // 3. Clear local draft (persisted now)
      await draftRepository.deleteDraft(selectedDate);

      // 4. Trigger background sync immediately
      void syncWorker.triggerSync();

      // 5. Navigate back to Home or previous screen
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
        <View style={[styles.topBar, { borderBottomColor: theme.colors.outline }]}>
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
                { color: theme.colors.onSurface, fontFamily: 'Inter_600SemiBold' },
              ]}
              numberOfLines={1}
            >
              {formattedDate}
            </Text>
            {draftStatus && (
              <Text
                style={[
                  styles.draftStatusText,
                  { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
                ]}
              >
                {draftStatus}
              </Text>
            )}
          </View>

          {isLocked ? (
            <View style={styles.lockedBadge}>
              <Ionicons name="lock-closed" size={16} color={theme.colors.onSurfaceMuted} />
              <Text
                style={[
                  styles.lockedBadgeText,
                  { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_500Medium' },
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
                {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.full,
                  opacity: pressed || isSaving ? 0.75 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.saveButtonText,
                  { color: theme.colors.onPrimary, fontFamily: 'Inter_600SemiBold' },
                ]}
              >
                Save
              </Text>
            </Pressable>
          )}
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
                { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_400Regular' },
              ]}
            >
              Memories older than 30 days are locked and read-only.
            </Text>
          </View>
        )}

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Daily Prompt Banner if present */}
          {promptBanner && (
            <View
              style={[
                styles.promptBanner,
                {
                  backgroundColor: theme.colors.surfaceVariant,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.md,
                },
              ]}
            >
              <View style={styles.promptBannerHeader}>
                <Ionicons
                  name="sparkles"
                  size={14}
                  color={theme.colors.primary}
                />
                <Text
                  style={[
                    styles.promptBannerTitle,
                    { color: theme.colors.primary, fontFamily: 'Inter_600SemiBold' },
                  ]}
                >
                  Prompt
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss prompt banner"
                  onPress={() => setPromptBanner(null)}
                  style={styles.dismissPromptButton}
                >
                  <Ionicons
                    name="close"
                    size={14}
                    color={theme.colors.onSurfaceMuted}
                  />
                </Pressable>
              </View>
              <Text
                style={[
                  styles.promptBannerText,
                  { color: theme.colors.onSurface, fontFamily: 'Lora_400Regular' },
                ]}
              >
                &ldquo;{promptBanner}&rdquo;
              </Text>
            </View>
          )}

          {/* Mood Selector (8 moods) */}
          <View style={styles.section}>
            <Text
              style={[
                styles.sectionLabel,
                { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_600SemiBold' },
              ]}
            >
              HOW DID TODAY FEEL?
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

          {/* Highlight and Date controls */}
          <View style={styles.controlRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isHighlight ? 'Memory highlighted' : 'Mark as highlight'
              }
              onPress={() => !isLocked && setIsHighlight(!isHighlight)}
              style={({ pressed }) => [
                styles.highlightPill,
                {
                  backgroundColor: isHighlight
                    ? theme.colors.primary
                    : theme.colors.surfaceVariant,
                  borderColor: isHighlight
                    ? theme.colors.primary
                    : theme.colors.outline,
                  borderRadius: theme.radii.full,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Ionicons
                name={isHighlight ? 'star' : 'star-outline'}
                size={16}
                color={
                  isHighlight ? theme.colors.onPrimary : theme.colors.onSurfaceMuted
                }
              />
              <Text
                style={[
                  styles.highlightText,
                  {
                    color: isHighlight
                      ? theme.colors.onPrimary
                      : theme.colors.onSurface,
                    fontFamily: 'Inter_600SemiBold',
                  },
                ]}
              >
                Highlight
              </Text>
            </Pressable>
          </View>

          {/* Title Input */}
          <TextInput
            style={[
              styles.titleInput,
              {
                color: theme.colors.onSurface,
                fontFamily: 'Lora_600SemiBold',
                borderBottomColor: theme.colors.outline,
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

          {/* Rich Text Toolbar */}
          {!isLocked && (
            <View
              style={[
                styles.toolbar,
                {
                  backgroundColor: theme.colors.surfaceVariant,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Format bold"
                onPress={() => applyFormatting('**', '**')}
                style={styles.toolButton}
              >
                <Text
                  style={[
                    styles.toolButtonText,
                    styles.boldText,
                    { color: theme.colors.onSurface },
                  ]}
                >
                  B
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Format heading"
                onPress={() => applyFormatting('## ')}
                style={styles.toolButton}
              >
                <Text
                  style={[
                    styles.toolButtonText,
                    styles.headingText,
                    { color: theme.colors.onSurface },
                  ]}
                >
                  H
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Format bullet list"
                onPress={() => applyFormatting('- ')}
                style={styles.toolButton}
              >
                <Ionicons
                  name="list"
                  size={16}
                  color={theme.colors.onSurface}
                />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Format quote"
                onPress={() => applyFormatting('> ')}
                style={styles.toolButton}
              >
                <Ionicons
                  name="chatbox-ellipses-outline"
                  size={16}
                  color={theme.colors.onSurface}
                />
              </Pressable>
            </View>
          )}

          {/* Multiline Body Editor */}
          <TextInput
            ref={bodyInputRef}
            style={[
              styles.bodyInput,
              {
                color: theme.colors.onSurface,
                fontFamily: 'Lora_400Regular',
              },
            ]}
            placeholder="What happened today? Write your memories, reflections, or moments worth holding onto..."
            placeholderTextColor={theme.colors.onSurfaceMuted}
            value={textContent}
            onChangeText={setTextContent}
            onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
            multiline
            textAlignVertical="top"
            editable={!isLocked}
          />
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  navButton: {
    padding: 6,
  },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  lockedBadgeText: {
    fontSize: 14,
  },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
  },
  lockedBannerText: {
    fontSize: 13,
    flex: 1,
  },
  topBarCenter: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: 8,
  },
  dateTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  draftStatusText: {
    fontSize: 11,
    marginTop: 2,
  },
  saveButton: {
    paddingVertical: 8,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 40,
  },
  promptBanner: {
    padding: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  promptBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  promptBannerTitle: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  dismissPromptButton: {
    padding: 2,
  },
  promptBannerText: {
    fontSize: 14,
    fontStyle: 'italic',
    lineHeight: 20,
  },
  section: {
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 11,
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  moodScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  moodChipSpacing: {
    marginRight: 8,
  },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 10,
  },
  highlightPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  highlightText: {
    fontSize: 13,
    fontWeight: '600',
  },
  titleInput: {
    fontSize: 20,
    fontWeight: '600',
    paddingVertical: 8,
    borderBottomWidth: 1,
    marginBottom: 14,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    marginBottom: 14,
    gap: 6,
  },
  toolButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolButtonText: {
    fontSize: 16,
  },
  boldText: {
    fontWeight: 'bold',
  },
  headingText: {
    fontWeight: '600',
  },
  bodyInput: {
    fontSize: 16,
    lineHeight: 24,
    minHeight: 220,
  },
});
