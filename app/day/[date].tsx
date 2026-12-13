import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { addDays, addMonths, addYears, format, parseISO, isFuture } from 'date-fns';
import {
  CAPSULE_HONESTY_DISCLOSURE,
  capsulesRepository,
  LocalCapsule,
} from '@/src/features/retention/capsulesRepository';
import { haptics } from '@/src/platform/haptics';
import { isPaperSoundMuted, playPageTurnFeedback } from '@/src/features/capture';
import {
  useTheme,
  useJournalFont,
  MoodType,
  NOTEBOOK_LINE_HEIGHT,
} from '@/src/theme';
import {
  MoodBadge,
  VoiceNoteCard,
  VideoMemoryCard,
  MapPreview,
  NotebookBackground,
  NotebookChecklist,
  PolaroidCard,
  HandDrawnHighlight,
  PaperDivider,
  PhotoViewerModal,
  DayCanvasView,
} from '@/src/components';
import { voiceAsr } from '@/src/platform/voiceAsr';
import { voiceTranscriptionQueue } from '@/src/features/voice/transcriptionQueue';
import { isFeatureEnabled } from '@/src/config/features';
import {
  taskRepository,
  LocalTask,
} from '@/src/features/tasks/taskRepository';
import { ocrService } from '@/src/features/ocr/ocrService';
import { generateImageContext } from '@/src/features/ocr/imageContextGenerator';
import {
  AnimatedDoodleCharacter,
  AnimatedNotebookEntrance,
  AnimatedPencilLoader,
} from '@/src/animation';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import {
  photoUploadQueue,
  LocalMediaUpload,
} from '@/src/features/photos';
import { localMediaManager } from '@/src/features/media/localMediaManager';
import {
  isLocalMediaUri,
  isRemoteHttpUrl,
  resolveMediaDisplayUri,
} from '@/src/features/media/resolveMediaUri';
import { createMediaSignedUrl } from '@/src/lib/storage';
import { isCloudSyncEnabled } from '@/src/features/sync/cloudSyncConfig';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { isMemoryDateLocked } from '@/src/utils/dateLimits';
import { organizationRepository } from '@/src/features/organization/organizationRepository';

export default function DayScreen() {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const router = useRouter();
  const params = useLocalSearchParams<{ date: string }>();
  const dateStr = params.date || format(new Date(), 'yyyy-MM-dd');
  const isLocked = isMemoryDateLocked(dateStr);
  const isFutureDate = isFuture(parseISO(dateStr));

  const [memory, setMemory] = useState<LocalMemory | null>(null);
  const [items, setItems] = useState<LocalMemoryItem[]>([]);
  const [tasks, setTasks] = useState<LocalTask[]>([]);
  const [memoryTags, setMemoryTags] = useState<string[]>([]);
  const [uploads, setUploads] = useState<LocalMediaUpload[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [scanningPhotoId, setScanningPhotoId] = useState<string | null>(null);
  const [ocrEdits, setOcrEdits] = useState<Record<string, string>>({});
  const [savingOcrId, setSavingOcrId] = useState<string | null>(null);
  const [transcriptEdits, setTranscriptEdits] = useState<Record<string, string>>({});
  const [savingTranscriptId, setSavingTranscriptId] = useState<string | null>(null);
  const [transcribingId, setTranscribingId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'page' | 'list'>('list');
  const userToggledViewRef = useRef(false);
  const [sealedCapsule, setSealedCapsule] = useState<LocalCapsule | null>(null);
  const [isCapsuleModalOpen, setIsCapsuleModalOpen] = useState(false);
  const [capsuleUnlockDate, setCapsuleUnlockDate] = useState(() =>
    format(addMonths(new Date(), 3), 'yyyy-MM-dd'),
  );
  const [capsuleHint, setCapsuleHint] = useState('');
  const [isSealingCapsule, setIsSealingCapsule] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<{
    id: string;
    uri: string;
    caption?: string | null;
  } | null>(null);

  const voiceTranscriptionAvailable =
    isFeatureEnabled('voiceTranscription') && voiceAsr.isSupported();
  const canvasDayViewEnabled = isFeatureEnabled('dayCanvasViewer');
  const timeCapsulesEnabled = isFeatureEnabled('timeCapsules');

  useEffect(() => {
    userToggledViewRef.current = false;
  }, [dateStr]);

  const loadData = useCallback(async () => {
    try {
      const [mem, dayTasks] = await Promise.all([
        localMemoryRepository.getMemoryByDate(dateStr),
        taskRepository.getTasksByDate(dateStr),
      ]);
      setMemory(mem);
      setTasks(dayTasks);

      if (mem) {
        if (timeCapsulesEnabled && typeof capsulesRepository.unlockDueCapsules === 'function') {
          await capsulesRepository.unlockDueCapsules().catch(() => {});
          const sealState = await capsulesRepository
            .isMemorySealed(mem.id)
            .catch(() => ({ sealed: false, capsule: null }));
          if (sealState.sealed && sealState.capsule) {
            setSealedCapsule(sealState.capsule);
            setItems([]);
            setUploads([]);
            setMemoryTags([]);
            setTasks([]);
            return;
          }
        }
        setSealedCapsule(null);

        const [loadedItems, loadedUploads, loadedTags] = await Promise.all([
          localMemoryRepository.getItemsByMemoryId(mem.id),
          photoUploadQueue.getUploadsForMemory(mem.id),
          organizationRepository.getTagsForMemory(mem.id),
        ]);
        setItems(loadedItems);
        setUploads(loadedUploads);
        setMemoryTags(loadedTags);

        if (!userToggledViewRef.current && canvasDayViewEnabled) {
          const hasSavedCanvasLayout = loadedItems.some(
            (i) => typeof i.pos_x === 'number' && typeof i.pos_y === 'number',
          );
          setViewMode(hasSavedCanvasLayout ? 'page' : 'list');
        }

        if (isCloudSyncEnabled()) {
          const remoteMediaItems = loadedItems.filter(
            (item) =>
              (item.item_type === 'photo' ||
                item.item_type === 'video' ||
                item.item_type === 'voice') &&
              item.media_path &&
              !isLocalMediaUri(item.media_path) &&
              !isRemoteHttpUrl(item.media_path),
          );
          if (remoteMediaItems.length > 0) {
            const urlEntries = await Promise.all(
              remoteMediaItems.map(async (item) => {
                const { signedUrl } = await createMediaSignedUrl(item.media_path!, 600);
                return signedUrl ? ([item.id, signedUrl] as const) : null;
              }),
            );
            const newUrls: Record<string, string> = {};
            for (const entry of urlEntries) {
              if (entry) {
                newUrls[entry[0]] = entry[1];
              }
            }
            if (Object.keys(newUrls).length > 0) {
              setSignedUrls((prev) => ({ ...prev, ...newUrls }));
            }
          }
        }
      } else {
        setSealedCapsule(null);
        setItems([]);
        setUploads([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [dateStr, canvasDayViewEnabled, timeCapsulesEnabled]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
      const unsubUploads = photoUploadQueue.subscribe(() => {
        void loadData();
      });
      const unsubTranscripts = voiceTranscriptionQueue.subscribe(() => {
        void loadData();
      });
      return () => {
        unsubUploads();
        unsubTranscripts();
      };
    }, [loadData]),
  );

  const handleToggleHighlight = async () => {
    if (!memory || isLocked) return;
    const newHighlight = !memory.is_highlight;
    const cloudEnabled = isCloudSyncEnabled();
    const updated: LocalMemory = {
      ...memory,
      is_highlight: newHighlight,
      sync_status: cloudEnabled ? 'pending_update' : 'synced',
      updated_at: new Date().toISOString(),
    };
    await localMemoryRepository.saveMemory(updated);
    setMemory(updated);
  };

  const handleSaveOcrCorrection = async (item: LocalMemoryItem) => {
    const correctedText = ocrEdits[item.id] ?? item.ocr_text ?? '';
    if (savingOcrId === item.id || correctedText === (item.ocr_text ?? '')) return;
    setSavingOcrId(item.id);
    try {
      const cleaned = correctedText.trim() || null;
      const aiContext = await generateImageContext({
        photoCaption: item.text_content,
        ocrText: cleaned,
        memory,
        siblingItems: items,
      });
      await localMemoryRepository.updateItemOcr(
        item.id,
        cleaned,
        'done',
        aiContext,
      );
      await loadData();
    } finally {
      setSavingOcrId(null);
    }
  };

  const handleSaveTranscript = async (item: LocalMemoryItem) => {
    const edited = transcriptEdits[item.id] ?? item.transcript_text ?? '';
    if (savingTranscriptId === item.id || edited === (item.transcript_text ?? '')) return;
    setSavingTranscriptId(item.id);
    try {
      await localMemoryRepository.updateItemTranscript(
        item.id,
        edited.trim() || null,
        'done',
      );
      await loadData();
    } finally {
      setSavingTranscriptId(null);
    }
  };

  const handleTranscribeVoiceItem = async (item: LocalMemoryItem) => {
    if (!voiceTranscriptionAvailable || transcribingId === item.id) return;
    setTranscribingId(item.id);
    try {
      await voiceTranscriptionQueue.enqueueVoiceItem(item.id);
      await loadData();
    } finally {
      setTranscribingId(null);
    }
  };

  const handleSealCapsule = async () => {
    if (!memory || isSealingCapsule) return;
    setIsSealingCapsule(true);
    try {
      const res = await capsulesRepository.sealMemory({
        memoryId: memory.id,
        unlockDate: capsuleUnlockDate.trim(),
        hint: capsuleHint.trim() || null,
      });
      if (!res.success) {
        Alert.alert('Time Capsule', res.error || 'Could not seal time capsule.');
        return;
      }
      setIsCapsuleModalOpen(false);
      setCapsuleHint('');
      await loadData();
    } finally {
      setIsSealingCapsule(false);
    }
  };

  const handleTogglePinned = async () => {
    if (!memory || isLocked) return;
    const isPinned = !memory.is_pinned;
    await localMemoryRepository.setPinned(memory.id, isPinned);
    setMemory({ ...memory, is_pinned: isPinned, updated_at: new Date().toISOString() });
  };

  const handleRetryUpload = async (uploadId: string) => {
    await photoUploadQueue.retryUpload(uploadId);
  };

  const handleToggleTask = async (taskId: string) => {
    if (isLocked) return;
    await taskRepository.toggleTask(taskId);
    await loadData();
  };

  const handleAddTask = async (title: string, habitKey: string | null) => {
    if (isLocked) return;
    await taskRepository.createTask({ date: dateStr, title, habitKey });
    await loadData();
  };

  const handleDeleteTask = async (taskId: string) => {
    if (isLocked) return;
    await taskRepository.deleteTask(taskId);
    await loadData();
  };

  const handleScanPhotoContext = async (itemId: string, imageUri: string) => {
    if (scanningPhotoId) return;
    setScanningPhotoId(itemId);
    try {
      const res = await ocrService.scanPhotoItem(itemId, imageUri);
      if (res.status === 'unavailable') {
        Alert.alert(
          'OCR Unavailable',
          res.error || 'Text recognition requires the Android/iOS build with ML Kit.',
        );
      }
      await loadData();
    } finally {
      setScanningPhotoId(null);
    }
  };

  const photoItems = items.filter((i) => i.item_type === 'photo');
  const videoItems = items.filter((i) => i.item_type === 'video');
  const voiceItems = items.filter((i) => i.item_type === 'voice');
  const textItems = items.filter((i) => i.item_type === 'text');
  const placeItem = items.find((i) => i.item_type === 'place');

  const effectivePlaceName = memory?.place_name || placeItem?.place_name || null;
  const effectiveLatitude = memory?.latitude ?? placeItem?.latitude ?? null;
  const effectiveLongitude = memory?.longitude ?? placeItem?.longitude ?? null;

  const handleRemovePlace = async () => {
    if (!memory || isLocked) return;
    const updatedMem: LocalMemory = {
      ...memory,
      place_name: null,
      latitude: null,
      longitude: null,
      sync_status: 'pending_update',
      updated_at: new Date().toISOString(),
    };
    await localMemoryRepository.saveMemory(updatedMem);
    setMemory(updatedMem);

    await syncQueueRepository.enqueue({
      entity_type: 'memory',
      entity_id: memory.id,
      operation: 'update',
      payload: JSON.stringify(updatedMem),
    });

    const placeItems = items.filter((i) => i.item_type === 'place');
    for (const pi of placeItems) {
      await localMemoryRepository.deleteItem(pi.id);
      await syncQueueRepository.enqueue({
        entity_type: 'memory_item',
        entity_id: pi.id,
        operation: 'delete',
        payload: JSON.stringify({ id: pi.id, memory_id: memory.id }),
      });
    }

    void syncWorker.triggerSync();
    await loadData();
  };

  const handleDeleteItem = async (itemId: string, itemType: string) => {
    if (isLocked) return;
    const targetItem = items.find((i) => i.id === itemId);
    Alert.alert('Delete Item', `Are you sure you want to delete this ${itemType}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await localMemoryRepository.deleteItem(itemId);
          if (targetItem) {
            await localMediaManager.deleteLocalMediaItem(targetItem);
          }
          if (memory && isCloudSyncEnabled()) {
            await syncQueueRepository.enqueue({
              entity_type: 'memory_item',
              entity_id: itemId,
              operation: 'delete',
              payload: JSON.stringify({ id: itemId, memory_id: memory.id }),
            });
            void syncWorker.triggerSync();
          }
          await loadData();
        },
      },
    ]);
  };

  const handleDeleteMemory = async () => {
    if (!memory || isLocked) return;
    Alert.alert(
      'Delete Memory',
      'Are you sure you want to delete this day and all its items?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const memId = memory.id;
            for (const item of items) {
              await localMediaManager.deleteLocalMediaItem(item);
            }
            await localMemoryRepository.deleteMemory(memId);
            if (isCloudSyncEnabled()) {
              await syncQueueRepository.enqueue({
                entity_type: 'memory',
                entity_id: memId,
                operation: 'delete',
                payload: JSON.stringify({ id: memId }),
              });
              void syncWorker.triggerSync();
            }
            router.replace('/(tabs)/home' as any);
          },
        },
      ],
    );
  };

  const formattedDate = format(parseISO(dateStr), 'EEE, MMM d, yyyy');

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      {/* Top Paper Toolbar Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: theme.colors.surface,
              borderBottomColor: theme.colors.outline,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={({ pressed }) => [
              styles.iconButton,
              { opacity: pressed ? 0.6 : 1 },
            ]}
            onPress={() => router.back()}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.onSurface} />
          </Pressable>

          <View style={styles.headerTitleContainer}>
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[
                styles.headerDate,
                {
                  color: theme.colors.onSurface,
                  fontFamily: theme.fonts.uiBold,
                },
              ]}
            >
              {formattedDate}
            </Text>
          </View>

          <View style={styles.headerRightActions}>
            {memory && !sealedCapsule ? (
              isLocked ? (
                <View style={styles.iconButton}>
                  <Ionicons name="lock-closed" size={18} color={theme.colors.onSurfaceMuted} />
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Edit day page"
                  style={({ pressed }) => [
                    styles.headerEditButton,
                    {
                      backgroundColor: theme.colors.primary,
                      borderColor: theme.colors.inkOutline,
                      borderRadius: theme.radii.sm,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: '/write' as any,
                      params: { date: dateStr },
                    })
                  }
                >
                  <Ionicons name="create-outline" size={16} color={theme.colors.onPrimary} />
                  <Text
                    style={{
                      color: theme.colors.onPrimary,
                      fontFamily: theme.fonts.uiBold,
                      fontSize: 13,
                    }}
                  >
                    Edit
                  </Text>
                </Pressable>
              )
            ) : (
              <View style={styles.iconButton} />
            )}
          </View>
        </View>

        {memory && !sealedCapsule && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[
              styles.dayActionRibbon,
              {
                backgroundColor: theme.colors.surface,
                borderBottomColor: theme.colors.outline,
              },
            ]}
            contentContainerStyle={styles.dayActionRibbonContent}
          >
            {!isLocked && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={memory.is_pinned ? 'Unpin memory' : 'Pin memory'}
                style={[
                  styles.dayActionPill,
                  {
                    backgroundColor: memory.is_pinned
                      ? theme.colors.surfaceVariant
                      : theme.colors.background,
                    borderColor: theme.colors.outline,
                  },
                ]}
                onPress={() => void handleTogglePinned()}
              >
                <Ionicons
                  name={memory.is_pinned ? 'bookmark' : 'bookmark-outline'}
                  size={15}
                  color={memory.is_pinned ? theme.colors.primary : theme.colors.onSurfaceMuted}
                />
                <Text
                  style={[
                    styles.dayActionPillText,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  {memory.is_pinned ? 'Pinned' : 'Pin'}
                </Text>
              </Pressable>
            )}

            {!isLocked && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add memory to a collection"
                style={[
                  styles.dayActionPill,
                  {
                    backgroundColor: theme.colors.background,
                    borderColor: theme.colors.outline,
                  },
                ]}
                onPress={() =>
                  router.push({ pathname: '/collections' as any, params: { date: dateStr } })
                }
              >
                <Ionicons name="albums-outline" size={15} color={theme.colors.notebook.violet} />
                <Text
                  style={[
                    styles.dayActionPillText,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  Volume
                </Text>
              </Pressable>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Memory Story"
              style={[
                styles.dayActionPill,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                },
              ]}
              onPress={() =>
                router.push({
                  pathname: '/story/[date]' as any,
                  params: { date: dateStr },
                })
              }
            >
              <Ionicons name="book-outline" size={15} color={theme.colors.notebook.violet} />
              <Text
                style={[
                  styles.dayActionPillText,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                Story
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Shareable Export Studio"
              style={[
                styles.dayActionPill,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                },
              ]}
              onPress={() =>
                router.push({
                  pathname: '/export-studio' as any,
                  params: { date: dateStr, tab: 'page_card' },
                })
              }
            >
              <Ionicons name="share-outline" size={15} color={theme.colors.primary} />
              <Text
                style={[
                  styles.dayActionPillText,
                  { color: theme.colors.primary, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                Export
              </Text>
            </Pressable>

            {!isLocked && timeCapsulesEnabled && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Seal entry in Time Capsule"
                style={[
                  styles.dayActionPill,
                  {
                    backgroundColor: theme.colors.background,
                    borderColor: theme.colors.outline,
                  },
                ]}
                onPress={() => setIsCapsuleModalOpen(true)}
              >
                <Ionicons name="hourglass-outline" size={15} color={theme.colors.notebook.violet} />
                <Text
                  style={[
                    styles.dayActionPillText,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  Capsule
                </Text>
              </Pressable>
            )}

            {!isLocked && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  memory.is_highlight ? 'Remove Highlight' : 'Set as Highlight'
                }
                style={[
                  styles.dayActionPill,
                  {
                    backgroundColor: memory.is_highlight
                      ? theme.colors.notebook.highlight
                      : theme.colors.background,
                    borderColor: memory.is_highlight
                      ? theme.colors.inkOutline
                      : theme.colors.outline,
                  },
                ]}
                onPress={handleToggleHighlight}
              >
                <Ionicons
                  name={memory.is_highlight ? 'star' : 'star-outline'}
                  size={15}
                  color={
                    memory.is_highlight
                      ? theme.colors.notebook.highlightInk
                      : theme.colors.onSurfaceMuted
                  }
                />
                <Text
                  style={[
                    styles.dayActionPillText,
                    {
                      color: memory.is_highlight
                        ? theme.colors.notebook.highlightInk
                        : theme.colors.onSurface,
                      fontFamily: theme.fonts.uiMedium,
                    },
                  ]}
                >
                  {memory.is_highlight ? 'Starred' : 'Highlight'}
                </Text>
              </Pressable>
            )}

            {!isLocked && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete day entry"
                style={[
                  styles.dayActionPill,
                  {
                    backgroundColor: theme.colors.background,
                    borderColor: theme.colors.danger,
                  },
                ]}
                onPress={handleDeleteMemory}
              >
                <Ionicons name="trash-outline" size={15} color={theme.colors.danger} />
                <Text
                  style={[
                    styles.dayActionPillText,
                    { color: theme.colors.danger, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  Delete
                </Text>
              </Pressable>
            )}

            {memoryTags.map((tag) => (
              <View
                key={tag}
                style={[
                  styles.memoryTag,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                  },
                ]}
              >
                <Text
                  style={{
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: theme.fonts.uiMedium,
                    fontSize: 12,
                  }}
                >
                  #{tag}
                </Text>
              </View>
            ))}
          </ScrollView>
        )}

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollFill}
          showsVerticalScrollIndicator={false}
        >
          <NotebookBackground
            variant={
              canvasDayViewEnabled && viewMode === 'page' && memory
                ? 'plainPaper'
                : 'fullNotebook'
            }
            marginLeft={34}
          >
            <View
              style={[
                styles.scrollContent,
                canvasDayViewEnabled && viewMode === 'page' && memory
                  ? styles.scrollContentPageMode
                  : null,
              ]}
            >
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
                  styles.lockedText,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                Memories older than 30 days are locked and read-only.
              </Text>
            </View>
          )}

          {isLoading ? (
            <View style={styles.loadingContainer}>
              <AnimatedPencilLoader color={theme.colors.primary} label="Opening page..." />
            </View>
          ) : sealedCapsule ? (
            <View
              style={[
                styles.emptyContainer,
                {
                  marginTop: 24,
                  marginHorizontal: 16,
                  padding: 20,
                  borderRadius: theme.radii.md,
                  borderWidth: 1,
                  borderColor: theme.colors.outline,
                  backgroundColor: theme.colors.surface,
                  gap: 10,
                },
              ]}
            >
              <Ionicons name="hourglass-outline" size={38} color={theme.colors.notebook.violet} />
              <Text style={[styles.emptyTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
                Time Capsule Sealed
              </Text>
              <Text style={[styles.emptySubtitle, { color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold }]}>
                Unlocks on {sealedCapsule.unlock_date}
              </Text>
              {sealedCapsule.hint ? (
                <Text style={[styles.emptySubtitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.ui }]}>
                  Hint: {sealedCapsule.hint}
                </Text>
              ) : null}
              <Text style={[styles.emptySubtitle, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                {CAPSULE_HONESTY_DISCLOSURE}
              </Text>
            </View>
          ) : !memory && items.length === 0 ? (
            <View style={styles.emptyContainer}>
              <AnimatedDoodleCharacter>
                <View
                  style={[
                    styles.emptyIconCircle,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.outline,
                      borderRadius: theme.radii.full,
                    },
                  ]}
                >
                  <Ionicons
                    name="calendar-outline"
                    size={34}
                    color={theme.colors.notebook.violet}
                  />
                </View>
              </AnimatedDoodleCharacter>
              <Text
                style={[
                  styles.emptyTitle,
                  {
                    color: theme.colors.onSurface,
                    fontFamily: theme.fonts.uiBold,
                  },
                ]}
              >
                No Memory for This Day
              </Text>
              <Text
                style={[
                  styles.emptySubtitle,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: theme.fonts.ui,
                  },
                ]}
              >
                Capture thoughts, a photo, or feelings from this date.
              </Text>
              {isLocked ? (
                <Text
                  style={[
                    styles.lockedEmptyText,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  This date is older than 30 days and can no longer be edited.
                </Text>
              ) : isFutureDate ? (
                <Text
                  style={[
                    styles.lockedEmptyText,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Future dates cannot be recorded or edited.
                </Text>
              ) : (
                <View style={styles.emptyButtons}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Write Memory"
                    style={({ pressed }) => [
                      styles.primaryButton,
                      theme.shadows.paper,
                      {
                        backgroundColor: theme.colors.primary,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                    onPress={() =>
                      router.push({
                        pathname: '/write' as any,
                        params: { date: dateStr },
                      })
                    }
                  >
                    <Ionicons
                      name="create-outline"
                      size={18}
                      color={theme.colors.onPrimary}
                      style={styles.buttonIcon}
                    />
                    <Text
                      style={[
                        styles.primaryButtonText,
                        { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      Write Note
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add Photo"
                    style={({ pressed }) => [
                      styles.secondaryButton,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                    onPress={() =>
                      router.push({
                        pathname: '/photos' as any,
                        params: { date: dateStr },
                      })
                    }
                  >
                    <Ionicons
                      name="camera-outline"
                      size={18}
                      color={theme.colors.onSurface}
                      style={styles.buttonIcon}
                    />
                    <Text
                      style={[
                        styles.secondaryButtonText,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Add Photo
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add Video"
                    style={({ pressed }) => [
                      styles.secondaryButton,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                    onPress={() =>
                      router.push({
                        pathname: '/video' as any,
                        params: { date: dateStr },
                      })
                    }
                  >
                    <Ionicons
                      name="videocam-outline"
                      size={18}
                      color={theme.colors.onSurface}
                      style={styles.buttonIcon}
                    />
                    <Text
                      style={[
                        styles.secondaryButtonText,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Add Video
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Record Voice"
                    style={({ pressed }) => [
                      styles.secondaryButton,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                    onPress={() =>
                      router.push({
                        pathname: '/voice' as any,
                        params: { date: dateStr },
                      })
                    }
                  >
                    <Ionicons
                      name="mic-outline"
                      size={18}
                      color={theme.colors.onSurface}
                      style={styles.buttonIcon}
                    />
                    <Text
                      style={[
                        styles.secondaryButtonText,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Voice
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add Place"
                    style={({ pressed }) => [
                      styles.secondaryButton,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.inkOutline,
                        borderRadius: theme.radii.sm,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                    onPress={() =>
                      router.push({
                        pathname: '/place' as any,
                        params: { date: dateStr },
                      })
                    }
                  >
                    <Ionicons
                      name="location-outline"
                      size={18}
                      color={theme.colors.onSurface}
                      style={styles.buttonIcon}
                    />
                    <Text
                      style={[
                        styles.secondaryButtonText,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Place
                    </Text>
                  </Pressable>
                </View>
              )}

              {tasks.length > 0 && (
                <View style={styles.checklistEmptyWrap}>
                  <NotebookChecklist
                    tasks={tasks}
                    editable={!isLocked}
                    onToggleTask={(taskId) => void handleToggleTask(taskId)}
                    onAddTask={(title, habitKey) =>
                      void handleAddTask(title, habitKey)
                    }
                    onDeleteTask={(taskId) => void handleDeleteTask(taskId)}
                  />
                </View>
              )}
            </View>
          ) : (
            <AnimatedNotebookEntrance translateY={10}>
              <View style={styles.dayDetails}>
                {/* Handwritten Date Annotation + Mood & Highlight Stamps */}
                <View style={styles.pageMetaHeader}>
                  <Text
                    style={[
                      styles.pageDateAnnotation,
                      {
                        color: theme.colors.primary,
                        fontFamily: theme.fonts.uiSemiBold,
                      },
                    ]}
                  >
                    {formattedDate}
                  </Text>

                  <View style={styles.stampsRow}>
                    {canvasDayViewEnabled && (
                      <View
                        style={[
                          styles.viewModeToggle,
                          {
                            backgroundColor: theme.colors.surfaceVariant,
                            borderColor: theme.colors.outline,
                            borderRadius: theme.radii.sm,
                          },
                        ]}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Page view"
                          accessibilityState={{ selected: viewMode === 'page' }}
                          onPress={() => {
                            userToggledViewRef.current = true;
                            haptics.light();
                            void isPaperSoundMuted().then((m) => playPageTurnFeedback(m));
                            setViewMode('page');
                          }}
                          style={[
                            styles.viewModePill,
                            viewMode === 'page' && { backgroundColor: theme.colors.primary },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontFamily: theme.fonts.uiSemiBold,
                              color:
                                viewMode === 'page'
                                  ? theme.colors.onPrimary
                                  : theme.colors.onSurfaceMuted,
                            }}
                          >
                            Page
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="List view"
                          accessibilityState={{ selected: viewMode === 'list' }}
                          onPress={() => {
                            userToggledViewRef.current = true;
                            haptics.light();
                            void isPaperSoundMuted().then((m) => playPageTurnFeedback(m));
                            setViewMode('list');
                          }}
                          style={[
                            styles.viewModePill,
                            viewMode === 'list' && { backgroundColor: theme.colors.primary },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontFamily: theme.fonts.uiSemiBold,
                              color:
                                viewMode === 'list'
                                  ? theme.colors.onPrimary
                                  : theme.colors.onSurfaceMuted,
                            }}
                          >
                            List
                          </Text>
                        </Pressable>
                      </View>
                    )}
                    {memory?.mood && (
                      <MoodBadge mood={memory.mood as MoodType} size="md" />
                    )}
                    {memory?.is_highlight && <HandDrawnHighlight size="md" />}
                  </View>
                </View>

                {canvasDayViewEnabled && viewMode === 'page' && memory ? (
                  <DayCanvasView
                    memory={memory}
                    items={items}
                    tasks={tasks}
                    tags={memoryTags}
                    uploads={uploads}
                    signedUrls={signedUrls}
                    onPressPhoto={(photo) => setSelectedPhoto(photo)}
                  />
                ) : (
                  <>
                {/* Title in user-chosen handwritten typography */}
                {memory?.title && (
                  <Text
                    style={[
                      styles.memoryTitle,
                      {
                        color: journalFont.inkColor,
                        fontFamily: journalFont.fontFamily,
                        includeFontPadding: false,
                      },
                    ]}
                  >
                    {memory.title}
                  </Text>
                )}

              {/* Continuous Diary Writing directly on ruled paper */}
              {textItems.map((item) => (
                <View key={item.id} style={styles.ruledNoteBlock}>
                  {!isLocked && (
                    <View style={styles.inlineNoteActions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Edit note"
                        onPress={() =>
                          router.push({
                            pathname: '/write' as any,
                            params: { date: dateStr },
                          })
                        }
                        style={({ pressed }) => [
                          styles.cardActionButton,
                          { opacity: pressed ? 0.6 : 1 },
                        ]}
                      >
                        <Ionicons
                          name="create-outline"
                          size={17}
                          color={theme.colors.primary}
                        />
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Delete note"
                        onPress={() => handleDeleteItem(item.id, 'note')}
                        style={({ pressed }) => [
                          styles.cardActionButton,
                          { opacity: pressed ? 0.6 : 1 },
                        ]}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={17}
                          color={theme.colors.danger}
                        />
                      </Pressable>
                    </View>
                  )}

                  <Text
                    style={[
                      styles.textContent,
                      {
                        color: journalFont.inkColor,
                        fontFamily: journalFont.fontFamily,
                        fontSize: journalFont.fontSize,
                        lineHeight: NOTEBOOK_LINE_HEIGHT,
                        paddingTop: journalFont.baselineOffset,
                        letterSpacing: journalFont.penTip.letterSpacing,
                        includeFontPadding: false,
                      },
                    ]}
                  >
                    {item.text_content}
                  </Text>
                </View>
              ))}

              {/* Notebook Checklist & Habits */}
              {(tasks.length > 0 || !isLocked) && (
                <NotebookChecklist
                  tasks={tasks}
                  editable={!isLocked}
                  onToggleTask={(taskId) => void handleToggleTask(taskId)}
                  onAddTask={(title, habitKey) =>
                    void handleAddTask(title, habitKey)
                  }
                  onDeleteTask={(taskId) => void handleDeleteTask(taskId)}
                />
              )}

              {/* Photos Gallery as Scrapbook Polaroids */}
              {photoItems.length > 0 && (
                <View style={styles.gallerySection}>
                  <Text
                    style={[
                      styles.sectionHeading,
                      {
                        color: theme.colors.onSurfaceMuted,
                        fontFamily: theme.fonts.uiBold,
                      },
                    ]}
                  >
                    Photos
                  </Text>

                  <View style={styles.photoGrid}>
                    {photoItems.map((item) => {
                      const upload = uploads.find((u) => u.item_id === item.id);
                      const imageSourceUri = resolveMediaDisplayUri({
                        mediaPath: item.media_path,
                        localUploadUri: upload?.local_uri,
                        signedUrl: signedUrls[item.id],
                      });
                      const thumbSourceUri =
                        resolveMediaDisplayUri({
                          mediaPath: item.thumbnail_path ?? item.media_path,
                          localUploadUri: upload?.local_uri,
                          signedUrl: signedUrls[item.id],
                        }) ?? imageSourceUri;

                      const isUploading = upload?.status === 'uploading';
                      const isFailed = upload?.status === 'failed';

                      return (
                        <View key={item.id}>
                          <PolaroidCard
                            imageUri={thumbSourceUri}
                            caption={item.text_content}
                            dateLabel={formattedDate}
                            aspectRatio={16 / 10}
                            accessibilityLabel={
                              item.text_content || 'View Photo in Full Screen'
                            }
                            onPress={() => {
                              if (imageSourceUri) {
                                setSelectedPhoto({
                                  id: item.id,
                                  uri: imageSourceUri,
                                  caption: item.text_content,
                                });
                              }
                            }}
                          placeholder={
                            <View style={styles.placeholderImage}>
                              <ActivityIndicator
                                size="small"
                                color={theme.colors.primary}
                              />
                            </View>
                          }
                          overlayTopRight={
                            !isLocked ? (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Delete photo"
                                onPress={() => handleDeleteItem(item.id, 'photo')}
                                style={({ pressed }) => [
                                  styles.photoDeleteOverlay,
                                  {
                                    backgroundColor: theme.colors.surface,
                                    borderColor: theme.colors.outline,
                                    borderRadius: theme.radii.full,
                                    opacity: pressed ? 0.7 : 0.92,
                                  },
                                ]}
                              >
                                <Ionicons
                                  name="trash-outline"
                                  size={16}
                                  color={theme.colors.danger}
                                />
                              </Pressable>
                            ) : undefined
                          }
                          overlayCenter={
                            isUploading ? (
                              <View
                                style={[
                                  styles.statusOverlay,
                                  { backgroundColor: theme.colors.surface },
                                ]}
                              >
                                <ActivityIndicator
                                  size="small"
                                  color={theme.colors.primary}
                                />
                                <Text
                                  style={[
                                    styles.statusText,
                                    {
                                      color: theme.colors.onSurface,
                                      fontFamily: theme.fonts.uiMedium,
                                    },
                                  ]}
                                >
                                  Uploading...
                                </Text>
                              </View>
                            ) : isFailed && upload ? (
                              <View
                                style={[
                                  styles.failedOverlay,
                                  { backgroundColor: theme.colors.surface },
                                ]}
                              >
                                <Ionicons
                                  name="alert-circle"
                                  size={22}
                                  color={theme.colors.danger}
                                />
                                <Text
                                  style={[
                                    styles.failedText,
                                    {
                                      color: theme.colors.danger,
                                      fontFamily: theme.fonts.uiMedium,
                                    },
                                  ]}
                                >
                                  Upload failed
                                </Text>
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel="Retry Upload"
                                  style={({ pressed }) => [
                                    styles.retryButton,
                                    {
                                      backgroundColor: theme.colors.primary,
                                      borderRadius: theme.radii.full,
                                      opacity: pressed ? 0.8 : 1,
                                    },
                                  ]}
                                  onPress={() => handleRetryUpload(upload.id)}
                                >
                                  <Ionicons
                                    name="refresh"
                                    size={14}
                                    color={theme.colors.onPrimary}
                                    style={styles.retryIcon}
                                  />
                                  <Text
                                    style={[
                                      styles.retryButtonText,
                                      {
                                        color: theme.colors.onPrimary,
                                        fontFamily: theme.fonts.uiSemiBold,
                                      },
                                    ]}
                                  >
                                    Retry
                                  </Text>
                                </Pressable>
                              </View>
                            ) : undefined
                          }
                          />
                          {(item.ai_context || item.ocr_text) ? (
                            <View
                              style={{
                                marginTop: 6,
                                paddingHorizontal: 10,
                                paddingVertical: 8,
                                backgroundColor: theme.colors.surface,
                                borderColor: theme.colors.outline,
                                borderWidth: 1,
                                borderRadius: theme.radii.sm,
                                gap: 6,
                              }}
                            >
                              {item.ai_context ? (
                                <View>
                                  <Text
                                    style={{
                                      fontSize: 11,
                                      color: theme.colors.primary,
                                      fontFamily: theme.fonts.uiBold,
                                      marginBottom: 2,
                                    }}
                                  >
                                    IMAGE CONTEXT (AI + NOTES)
                                  </Text>
                                  <Text
                                    style={{
                                      fontSize: 13,
                                      lineHeight: 18,
                                      color: theme.colors.onSurface,
                                      fontFamily: theme.fonts.ui,
                                    }}
                                  >
                                    {item.ai_context}
                                  </Text>
                                </View>
                              ) : null}

                              {item.ocr_text ? (
                                <View>
                                  <Text
                                    style={{
                                      fontSize: 11,
                                      color: theme.colors.primary,
                                      fontFamily: theme.fonts.uiBold,
                                      marginBottom: 2,
                                    }}
                                  >
                                    SCANNED TEXT (OCR)
                                  </Text>
                                  <TextInput
                                    accessibilityLabel="Correct recognized photo text"
                                    multiline
                                    editable={!isLocked}
                                    value={ocrEdits[item.id] ?? item.ocr_text}
                                    onChangeText={(value) =>
                                      setOcrEdits((current) => ({ ...current, [item.id]: value }))
                                    }
                                    style={[
                                      styles.ocrEditInput,
                                      {
                                        color: theme.colors.onSurfaceMuted,
                                        backgroundColor: theme.colors.background,
                                        borderColor: theme.colors.outline,
                                        fontFamily: theme.fonts.ui,
                                      },
                                    ]}
                                  />
                                  {!isLocked && (ocrEdits[item.id] ?? item.ocr_text) !== item.ocr_text && (
                                    <Pressable
                                      accessibilityRole="button"
                                      accessibilityLabel="Save corrected OCR text"
                                      disabled={savingOcrId === item.id}
                                      onPress={() => void handleSaveOcrCorrection(item)}
                                      style={({ pressed }) => [
                                        styles.ocrSaveButton,
                                        {
                                          backgroundColor: theme.colors.primary,
                                          opacity: pressed || savingOcrId === item.id ? 0.7 : 1,
                                        },
                                      ]}
                                    >
                                      <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiSemiBold, fontSize: 12 }}>
                                        Save corrected text
                                      </Text>
                                    </Pressable>
                                  )}
                                </View>
                              ) : null}
                            </View>
                          ) : imageSourceUri ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Scan photo text and build context"
                              onPress={() =>
                                void handleScanPhotoContext(item.id, imageSourceUri)
                              }
                              disabled={scanningPhotoId === item.id}
                              style={({ pressed }) => [
                                {
                                  marginTop: 6,
                                  paddingHorizontal: 10,
                                  paddingVertical: 7,
                                  backgroundColor: theme.colors.surface,
                                  borderColor: theme.colors.outline,
                                  borderWidth: 1,
                                  borderRadius: theme.radii.sm,
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 6,
                                  opacity: pressed ? 0.75 : 1,
                                },
                              ]}
                            >
                              <Ionicons
                                name="scan-outline"
                                size={14}
                                color={theme.colors.primary}
                              />
                              <Text
                                style={{
                                  fontSize: 12,
                                  color: theme.colors.primary,
                                  fontFamily: theme.fonts.uiSemiBold,
                                }}
                              >
                                {scanningPhotoId === item.id
                                  ? 'Scanning photo & building context...'
                                  : 'Scan Photo & Build Context'}
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Videos Section */}
              {videoItems.length > 0 && (
                <View style={styles.gallerySection}>
                  <Text
                    style={[
                      styles.sectionHeading,
                      {
                        color: theme.colors.onSurfaceMuted,
                        fontFamily: theme.fonts.uiBold,
                      },
                    ]}
                  >
                    Videos
                  </Text>
                  <View style={styles.photoGrid}>
                    {videoItems.map((item) => {
                      const upload = uploads.find((u) => u.item_id === item.id);
                      const videoSourceUri = resolveMediaDisplayUri({
                        mediaPath: item.media_path,
                        localUploadUri: upload?.local_uri,
                        signedUrl: signedUrls[item.id],
                      });
                      return (
                        <VideoMemoryCard
                          key={item.id}
                          uri={videoSourceUri}
                          durationSec={item.duration_sec}
                          caption={item.text_content}
                          mediaSource={item.media_source}
                          onDelete={
                            isLocked
                              ? undefined
                              : () => handleDeleteItem(item.id, 'video')
                          }
                        />
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Voice Notes Section */}
              {voiceItems.length > 0 && (
                <View style={styles.voiceSection}>
                  <Text
                    style={[
                      styles.sectionHeading,
                      {
                        color: theme.colors.onSurfaceMuted,
                        fontFamily: theme.fonts.uiBold,
                      },
                    ]}
                  >
                    Voice Notes
                  </Text>
                  <View style={styles.voiceList}>
                    {voiceItems.map((item) => {
                      const upload = uploads.find((u) => u.item_id === item.id);
                      const audioSourceUri = resolveMediaDisplayUri({
                        mediaPath: item.media_path,
                        localUploadUri: upload?.local_uri,
                        signedUrl: signedUrls[item.id],
                      });

                      return (
                        <View key={item.id} style={{ gap: 6 }}>
                          <VoiceNoteCard
                            uri={audioSourceUri || ''}
                            durationSec={item.duration_sec || 15}
                            caption={item.text_content}
                            uploadStatus={upload?.status || 'synced'}
                            onRetryUpload={
                              upload ? () => handleRetryUpload(upload.id) : undefined
                            }
                            onDelete={
                              isLocked
                                ? undefined
                                : () => handleDeleteItem(item.id, 'voice note')
                            }
                          />
                          {(voiceTranscriptionAvailable || Boolean(item.transcript_text)) && (
                            <View
                              style={{
                                padding: 10,
                                borderRadius: theme.radii.sm,
                                borderWidth: 1,
                                borderColor: theme.colors.outline,
                                backgroundColor: theme.colors.surface,
                                gap: 6,
                              }}
                            >
                              <View
                                style={{
                                  flexDirection: 'row',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: 11,
                                    color: theme.colors.primary,
                                    fontFamily: theme.fonts.uiBold,
                                  }}
                                >
                                  VOICE TRANSCRIPT
                                </Text>
                                {voiceTranscriptionAvailable && !isLocked && (
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={
                                      item.transcript_text
                                        ? 'Re-transcribe voice note'
                                        : 'Transcribe voice note'
                                    }
                                    disabled={transcribingId === item.id}
                                    onPress={() => void handleTranscribeVoiceItem(item)}
                                    style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}
                                  >
                                    <Text
                                      style={{
                                        fontSize: 12,
                                        color: theme.colors.primary,
                                        fontFamily: theme.fonts.uiSemiBold,
                                      }}
                                    >
                                      {transcribingId === item.id ||
                                      item.transcript_status === 'pending'
                                        ? 'Transcribing...'
                                        : item.transcript_text
                                          ? 'Re-transcribe'
                                          : 'Transcribe on-device'}
                                    </Text>
                                  </Pressable>
                                )}
                              </View>
                              {(item.transcript_text !== null && item.transcript_text !== undefined) ||
                              transcriptEdits[item.id] !== undefined ? (
                                <>
                                  <TextInput
                                    accessibilityLabel="Edit voice transcript"
                                    multiline
                                    editable={!isLocked}
                                    value={transcriptEdits[item.id] ?? item.transcript_text ?? ''}
                                    onChangeText={(value) =>
                                      setTranscriptEdits((prev) => ({ ...prev, [item.id]: value }))
                                    }
                                    style={[
                                      styles.ocrEditInput,
                                      {
                                        color: theme.colors.onSurface,
                                        backgroundColor: theme.colors.background,
                                        borderColor: theme.colors.outline,
                                        fontFamily: theme.fonts.ui,
                                      },
                                    ]}
                                  />
                                  {!isLocked &&
                                    (transcriptEdits[item.id] ?? item.transcript_text ?? '') !==
                                      (item.transcript_text ?? '') && (
                                      <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel="Save voice transcript"
                                        disabled={savingTranscriptId === item.id}
                                        onPress={() => void handleSaveTranscript(item)}
                                        style={[
                                          styles.ocrSaveButton,
                                          { backgroundColor: theme.colors.primary },
                                        ]}
                                      >
                                        <Text
                                          style={{
                                            color: theme.colors.onPrimary,
                                            fontFamily: theme.fonts.uiSemiBold,
                                            fontSize: 12,
                                          }}
                                        >
                                          Save transcript
                                        </Text>
                                      </Pressable>
                                    )}
                                </>
                              ) : item.transcript_status === 'pending' ? (
                                <Text
                                  style={{
                                    fontSize: 12,
                                    color: theme.colors.onSurfaceMuted,
                                    fontFamily: theme.fonts.ui,
                                  }}
                                >
                                  Queued for offline transcription...
                                </Text>
                              ) : null}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Location Stamp Section */}
              {effectivePlaceName && (
                <View style={styles.placeSection}>
                  <MapPreview
                    placeName={effectivePlaceName}
                    latitude={effectiveLatitude}
                    longitude={effectiveLongitude}
                    onEdit={
                      isLocked
                        ? undefined
                        : () =>
                            router.push({
                              pathname: '/place' as any,
                              params: { date: dateStr },
                            })
                    }
                    onRemove={isLocked ? undefined : handleRemovePlace}
                  />
                </View>
              )}

              {!isLocked && (
                <>
                  <PaperDivider />
                  <View style={styles.addMoreRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Add Photo to this day"
                      style={({ pressed }) => [
                        styles.addMoreButton,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                      onPress={() =>
                        router.push({
                          pathname: '/photos' as any,
                          params: { date: dateStr },
                        })
                      }
                    >
                      <Ionicons
                        name="camera-outline"
                        size={16}
                        color={theme.colors.primary}
                        style={styles.buttonIcon}
                      />
                      <Text
                        style={[
                          styles.addMoreText,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        Add Photo
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Add Video to this day"
                      style={({ pressed }) => [
                        styles.addMoreButton,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                      onPress={() =>
                        router.push({
                          pathname: '/video' as any,
                          params: { date: dateStr },
                        })
                      }
                    >
                      <Ionicons
                        name="videocam-outline"
                        size={16}
                        color={theme.colors.primary}
                        style={styles.buttonIcon}
                      />
                      <Text
                        style={[
                          styles.addMoreText,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        Add Video
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Record Voice note for this day"
                      style={({ pressed }) => [
                        styles.addMoreButton,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                      onPress={() =>
                        router.push({
                          pathname: '/voice' as any,
                          params: { date: dateStr },
                        })
                      }
                    >
                      <Ionicons
                        name="mic-outline"
                        size={16}
                        color={theme.colors.notebook.violet}
                        style={styles.buttonIcon}
                      />
                      <Text
                        style={[
                          styles.addMoreText,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        Voice
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Write more notes for this day"
                      style={({ pressed }) => [
                        styles.addMoreButton,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                      onPress={() =>
                        router.push({
                          pathname: '/write' as any,
                          params: { date: dateStr },
                        })
                      }
                    >
                      <Ionicons
                        name="create-outline"
                        size={16}
                        color={theme.colors.onSurface}
                        style={styles.buttonIcon}
                      />
                      <Text
                        style={[
                          styles.addMoreText,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        Write Note
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Set or edit place for this day"
                      style={({ pressed }) => [
                        styles.addMoreButton,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                      onPress={() =>
                        router.push({
                          pathname: '/place' as any,
                          params: { date: dateStr },
                        })
                      }
                    >
                      <Ionicons
                        name="location-outline"
                        size={16}
                        color={theme.colors.primary}
                        style={styles.buttonIcon}
                      />
                      <Text
                        style={[
                          styles.addMoreText,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        {effectivePlaceName ? 'Edit Place' : 'Place'}
                      </Text>
                    </Pressable>
                  </View>
                </>
              )}
                  </>
                )}
              </View>
            </AnimatedNotebookEntrance>
          )}
            </View>
          </NotebookBackground>
        </ScrollView>

        {/* Expanded Photo Preview Modal */}
        <PhotoViewerModal
          visible={Boolean(selectedPhoto)}
          uri={selectedPhoto?.uri ?? null}
          caption={selectedPhoto?.caption}
          closeAccessibilityLabel="Close photo preview"
          onClose={() => setSelectedPhoto(null)}
          onDelete={() => {
            if (!selectedPhoto) return;
            const photoId = selectedPhoto.id;
            setSelectedPhoto(null);
            void handleDeleteItem(photoId, 'photo');
          }}
        />

        {/* Time Capsule Modal (Phase 3.4) */}
        <Modal
          visible={isCapsuleModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setIsCapsuleModalOpen(false)}
        >
          <View style={[styles.modalOverlay, { backgroundColor: theme.colors.backdrop, justifyContent: 'center', padding: 18 }]}>
            <View
              style={{
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderWidth: 1,
                borderRadius: theme.radii.md,
                padding: 18,
                gap: 10,
              }}
            >
              <Text style={{ fontSize: 18, color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }}>
                Seal Time Capsule
              </Text>
              <Text style={{ fontSize: 12, lineHeight: 18, color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }}>
                {CAPSULE_HONESTY_DISCLOSURE}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { label: '+30 days', d: format(addDays(new Date(), 30), 'yyyy-MM-dd') },
                  { label: '+6 months', d: format(addMonths(new Date(), 6), 'yyyy-MM-dd') },
                  { label: '+1 year', d: format(addYears(new Date(), 1), 'yyyy-MM-dd') },
                ].map((opt) => (
                  <Pressable
                    key={opt.label}
                    accessibilityRole="button"
                    onPress={() => setCapsuleUnlockDate(opt.d)}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 10,
                      justifyContent: 'center',
                      borderWidth: 1,
                      borderColor: capsuleUnlockDate === opt.d ? theme.colors.primary : theme.colors.outline,
                      borderRadius: theme.radii.sm,
                      backgroundColor: capsuleUnlockDate === opt.d ? theme.colors.primary : theme.colors.background,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontFamily: theme.fonts.uiSemiBold,
                        color: capsuleUnlockDate === opt.d ? theme.colors.onPrimary : theme.colors.onSurface,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                accessibilityLabel="Time capsule unlock date YYYY-MM-DD"
                value={capsuleUnlockDate}
                onChangeText={setCapsuleUnlockDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                style={[styles.ocrEditInput, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
              />
              <TextInput
                accessibilityLabel="Optional capsule hint"
                value={capsuleHint}
                onChangeText={setCapsuleHint}
                placeholder="Optional note or hint shown while sealed"
                placeholderTextColor={theme.colors.onSurfaceMuted}
                style={[styles.ocrEditInput, { color: theme.colors.onSurface, borderColor: theme.colors.outline, backgroundColor: theme.colors.background }]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Confirm seal time capsule"
                disabled={isSealingCapsule}
                onPress={() => void handleSealCapsule()}
                style={{
                  minHeight: 44,
                  borderRadius: theme.radii.sm,
                  backgroundColor: theme.colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 14 }}>
                  {isSealingCapsule ? 'Sealing...' : `Seal until ${capsuleUnlockDate}`}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setIsCapsuleModalOpen(false)}
                style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium, fontSize: 14 }}>
                  Cancel
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
    minWidth: 0,
  },
  headerDate: {
    fontSize: 16,
    lineHeight: 20,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerEditButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
  },
  dayActionRibbon: {
    flexGrow: 0,
    borderBottomWidth: 1,
  },
  dayActionRibbonContent: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
    alignItems: 'center',
  },
  dayActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: 999,
  },
  dayActionPillText: {
    fontSize: 12,
  },
  scrollView: {
    flex: 1,
  },
  scrollFill: {
    flexGrow: 1,
  },
  scrollContent: {
    paddingLeft: 46, // Past pink margin line
    paddingRight: 18,
    paddingTop: 18,
    paddingBottom: 60,
  },
  scrollContentPageMode: {
    paddingLeft: 12,
    paddingRight: 12,
    paddingTop: 14,
  },
  lockedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderWidth: 1,
    marginBottom: 14,
  },
  lockedText: {
    fontSize: 13,
    flex: 1,
  },
  loadingContainer: {
    paddingVertical: 64,
    alignItems: 'center',
  },
  emptyContainer: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 12,
  },
  checklistEmptyWrap: {
    width: '100%',
    marginTop: 12,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 24,
    lineHeight: 30,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 12,
  },
  lockedEmptyText: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },
  emptyButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 14,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderWidth: 1,
    minHeight: 46,
  },
  primaryButtonText: {
    fontSize: 14,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderWidth: 1,
    minHeight: 46,
  },
  secondaryButtonText: {
    fontSize: 14,
  },
  buttonIcon: {
    marginRight: 6,
  },
  dayDetails: {
    gap: 16,
  },
  pageMetaHeader: {
    gap: 8,
  },
  pageDateAnnotation: {
    fontSize: 16,
    lineHeight: 22,
  },
  stampsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  memoryTitle: {
    fontSize: 30,
    lineHeight: 38,
  },
  memoryTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
    marginBottom: 8,
  },
  memoryTag: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
  },
  ocrEditInput: {
    minHeight: 60,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
    lineHeight: 19,
    textAlignVertical: 'top',
  },
  ocrSaveButton: {
    alignSelf: 'flex-start',
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 6,
  },
  ruledNoteBlock: {
    position: 'relative',
    paddingVertical: 2,
  },
  inlineNoteActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 6,
    marginBottom: 2,
  },
  cardActionButton: {
    padding: 4,
  },
  textContent: {
    // Line-height matched to NOTEBOOK_LINE_HEIGHT (28) inline
  },
  gallerySection: {
    gap: 12,
    marginTop: 6,
  },
  sectionHeading: {
    fontSize: 12,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  photoGrid: {
    gap: 18,
  },
  placeholderImage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoDeleteOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 34,
    height: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusOverlay: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusText: {
    fontSize: 12,
  },
  failedOverlay: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    padding: 10,
    gap: 6,
    alignItems: 'center',
  },
  failedText: {
    fontSize: 12,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  retryIcon: {
    marginRight: 4,
  },
  retryButtonText: {
    fontSize: 12,
  },
  voiceSection: {
    gap: 10,
    marginTop: 4,
  },
  viewModeToggle: {
    flexDirection: 'row',
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  viewModePill: {
    minHeight: 44,
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 6,
  },
  voiceList: {
    gap: 10,
  },
  placeSection: {
    marginTop: 4,
  },
  addMoreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  addMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderWidth: 1,
    minHeight: 42,
  },
  addMoreText: {
    fontSize: 13,
  },
  modalOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 100,
  },
  modalSafeArea: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalBody: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
    gap: 16,
  },
  modalImage: {
    width: '100%',
    height: '75%',
  },
  modalCaptionContainer: {
    padding: 14,
    borderWidth: 1,
  },
  modalCaptionText: {
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
  },
});
