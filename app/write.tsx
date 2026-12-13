import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  AppState,
  StyleSheet,
  Text,
  View,
  TextInput,
  ScrollView,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Modal,
} from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import {
  useTheme,
  useJournalFont,
  MoodType,
  NOTEBOOK_LINE_HEIGHT,
  resolveJournalFontFace,
  getJournalFontOption,
  getPenTipOption,
  JournalFontId,
  PenTipId,
  InkColorId,
} from '@/src/theme';
import {
  RichTextSpan,
  RichTextStyle,
  applyStyleToSelectionOrWord,
  applyTextDiff,
  autoFormatRichSpans,
  mergeRichSpansIntoMeta,
  parseRichSpansFromMeta,
} from '@/src/features/memories/richText';
import {
  NotebookBackground,
  PaperNote,
  DraggablePolaroid,
  DraggableVideoCard,
  DraggableVoiceCard,
  DraggableInkNote,
  NotebookChecklist,
} from '@/src/components';
import { AnimatedNotebookEntrance, AnimatedSaveStamp } from '@/src/animation';
import { haptics } from '@/src/platform/haptics';
import { draftRepository } from '@/src/features/drafts/draftRepository';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { taskRepository, LocalTask } from '@/src/features/tasks/taskRepository';
import {
  CanvasPositionedItem,
  layoutCanvasItems,
  tidyCanvasItems,
} from '@/src/features/memories/canvasLayout';
import { photoUploadQueue } from '@/src/features/photos/photoUploadQueue';
import { imagePicker } from '@/src/platform/imagePicker';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';
import { crypto } from '@/src/platform/crypto';
import { useAuthStore } from '@/src/features/auth';
import { isMemoryDateLocked } from '@/src/utils/dateLimits';
import { organizationRepository } from '@/src/features/organization/organizationRepository';
import Svg, { Path } from 'react-native-svg';
import {
  createStickerFromImage,
  DrawingStroke,
  eraseStrokesNearPoint,
  pointsToSvgPath,
} from '@/src/features/capture';
import {
  generateLiveWritingSuggestion,
  runJournalAiAction,
  JournalAiAction,
} from '@/src/features/aiActions/journalAiActions';
import { generateAutoPhotoCaption } from '@/src/features/ocr/imageContextGenerator';
import {
  generateUniqueScrapbookLayout,
  ScrapbookSpreadPlan,
} from '@/src/features/memories/scrapbookTemplates';
import { useAiSettingsStore } from '@/src/features/aiActions/aiSettingsStore';
import { localAiManager } from '@/src/platform/localAi';
import { isFeatureEnabled } from '@/src/config/features';
import { DAY_TEMPLATES, DayTemplateSpec } from '@/src/features/retention/chaptersAndTemplates';
import { findRelatedMemories, RelatedMemoryMatch } from '@/src/features/retention/echoesAndLetters';
import { capsulesRepository } from '@/src/features/retention/capsulesRepository';
import { localDb } from '@/src/platform/localDb';

interface CanvasPhotoItem {
  id: string;
  uri: string;
  caption?: string | null;
  x: number;
  y: number;
}

interface FloatingNoteItem {
  id: string;
  text: string;
  x: number;
  y: number;
}

interface CanvasVideoItem {
  id: string;
  thumbnailUri?: string | null;
  caption?: string | null;
  durationSec?: number | null;
  x: number;
  y: number;
}

interface CanvasVoiceItem {
  id: string;
  caption?: string | null;
  durationSec?: number | null;
  x: number;
  y: number;
}

// Expansive physical OneNote-style sheet dimensions so scrolling and
// placing photos, videos, voice memos, and floating notes never feels cramped
export const SHEET_BASE_WIDTH = 960;
export const SHEET_BASE_HEIGHT = 1800;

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
  const [tagsText, setTagsText] = useState('');
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [aiAction, setAiAction] = useState<JournalAiAction>('draft');
  const [aiUseNotes, setAiUseNotes] = useState(true);
  const [aiUseOcr, setAiUseOcr] = useState(false);
  const [aiUseChecklist, setAiUseChecklist] = useState(false);
  const [aiResultText, setAiResultText] = useState('');
  const [aiEngineLabel, setAiEngineLabel] = useState('');
  const [isGeneratingAiResult, setIsGeneratingAiResult] = useState(false);
  const aiAbortRef = useRef<AbortController | null>(null);
  const smartFeaturesEnabled = useAiSettingsStore((s) => s.smartFeaturesEnabled);
  const [isTemplatesModalOpen, setIsTemplatesModalOpen] = useState(false);
  const [isRelatedModalOpen, setIsRelatedModalOpen] = useState(false);
  const [relatedMemories, setRelatedMemories] = useState<RelatedMemoryMatch[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [savedDrawings, setSavedDrawings] = useState<
    { id: string; x: number; y: number; width: number; height: number; strokes: DrawingStroke[] }[]
  >([]);
  const [isDrawingOpen, setIsDrawingOpen] = useState(false);
  const [drawingTool, setDrawingTool] = useState<'pen' | 'eraser'>('pen');
  const [drawingStrokes, setDrawingStrokes] = useState<DrawingStroke[]>([]);
  const [redoStrokes, setRedoStrokes] = useState<DrawingStroke[]>([]);
  const [activeStrokePoints, setActiveStrokePoints] = useState<{ x: number; y: number }[]>([]);
  const activePointsRef = useRef<{ x: number; y: number }[]>([]);
  const [textContent, setTextContent] = useState('');
  const [richSpans, setRichSpans] = useState<RichTextSpan[]>([]);
  const [activeBold, setActiveBold] = useState(false);
  const [activeItalic, setActiveItalic] = useState(false);
  const [autoFormatEnabled, setAutoFormatEnabled] = useState(true);
  const [selectedMood, setSelectedMood] = useState<MoodType | null>(null);
  const [isHighlight, setIsHighlight] = useState(false);
  const [promptBanner, setPromptBanner] = useState<string | null>(initialPrompt);
  const [scrapbookSpread, setScrapbookSpread] = useState<ScrapbookSpreadPlan | null>(null);
  const [isSparkDismissed, setIsSparkDismissed] = useState(false);
  const [draftStatus, setDraftStatus] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isPenTrayOpen, setIsPenTrayOpen] = useState(true);
  const [zoomScale, setZoomScale] = useState(1);
  const [tasks, setTasks] = useState<LocalTask[]>([]);
  const [showChecklist, setShowChecklist] = useState(false);
  const [canvasPhotos, setCanvasPhotos] = useState<CanvasPhotoItem[]>([]);
  const [canvasVideos, setCanvasVideos] = useState<CanvasVideoItem[]>([]);
  const [canvasVoices, setCanvasVoices] = useState<CanvasVoiceItem[]>([]);
  const [floatingNotes, setFloatingNotes] = useState<FloatingNoteItem[]>([]);
  const [isDraggingCanvasItem, setIsDraggingCanvasItem] = useState(false);
  const [isPinching, setIsPinching] = useState(false);
  const [tidyUndoSnapshot, setTidyUndoSnapshot] = useState<CanvasPositionedItem[] | null>(null);
  const [writingColumnHeight, setWritingColumnHeight] = useState(0);
  const [isPlacingNote, setIsPlacingNote] = useState(false);
  const [selection, setSelection] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });
  const [canvasViewport, setCanvasViewport] = useState({
    scrollX: 0,
    scrollY: 0,
    width: 0,
    height: 0,
  });

  const pinchInitialDistRef = useRef<number | null>(null);
  const pinchInitialScaleRef = useRef<number>(1);
  const bodyInputRef = useRef<any>(null);
  const isInitialLoadRef = useRef(true);
  const autosaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isMountedRef = useRef(true);

  const minimumCanvasItemY =
    NOTEBOOK_LINE_HEIGHT + writingColumnHeight + NOTEBOOK_LINE_HEIGHT;
  const allCanvasItems = useMemo<CanvasPositionedItem[]>(
    () => [
      ...canvasPhotos.map(({ id, x, y }) => ({ id, kind: 'photo' as const, x, y })),
      ...canvasVideos.map(({ id, x, y }) => ({ id, kind: 'video' as const, x, y })),
      ...canvasVoices.map(({ id, x, y }) => ({ id, kind: 'voice' as const, x, y })),
      ...floatingNotes.map(({ id, x, y }) => ({ id, kind: 'note' as const, x, y })),
    ],
    [canvasPhotos, canvasVideos, canvasVoices, floatingNotes],
  );

  const applyCanvasPositions = (positions: CanvasPositionedItem[]) => {
    const positionById = new Map(positions.map((item) => [item.id, item]));
    setCanvasPhotos((current) => current.map((item) => {
      const position = positionById.get(item.id);
      return position ? { ...item, x: position.x, y: position.y } : item;
    }));
    setCanvasVideos((current) => current.map((item) => {
      const position = positionById.get(item.id);
      return position ? { ...item, x: position.x, y: position.y } : item;
    }));
    setCanvasVoices((current) => current.map((item) => {
      const position = positionById.get(item.id);
      return position ? { ...item, x: position.x, y: position.y } : item;
    }));
    setFloatingNotes((current) => current.map((item) => {
      const position = positionById.get(item.id);
      return position ? { ...item, x: position.x, y: position.y } : item;
    }));
  };

  const handleTidyCanvas = () => {
    if (tidyUndoSnapshot) {
      applyCanvasPositions(tidyUndoSnapshot);
      setTidyUndoSnapshot(null);
      return;
    }
    setTidyUndoSnapshot(allCanvasItems.map((item) => ({ ...item })));
    applyCanvasPositions(tidyCanvasItems(allCanvasItems, minimumCanvasItemY));
  };
  const laidOutCanvasItems = useMemo(
    () => layoutCanvasItems(allCanvasItems, minimumCanvasItemY),
    [allCanvasItems, minimumCanvasItemY],
  );
  const sheetHeight = Math.max(
    SHEET_BASE_HEIGHT,
    minimumCanvasItemY + NOTEBOOK_LINE_HEIGHT * 4,
    ...laidOutCanvasItems.map((item) => item.y + 200),
  );
  const canvasPositionById = useMemo(
    () => new Map(laidOutCanvasItems.map((item) => [item.id, item])),
    [laidOutCanvasItems],
  );

  useEffect(() => {
    const positions = canvasPositionById;
    const persistChangedPositions = <T extends { id: string; x: number; y: number }>(
      items: T[],
    ) => {
      for (const item of items) {
        const position = positions.get(item.id);
        if (position && (position.x !== item.x || position.y !== item.y)) {
          void localMemoryRepository.updateItemCanvasPosition(
            item.id,
            position.x,
            position.y,
          );
        }
      }
    };

    persistChangedPositions(canvasPhotos);
    persistChangedPositions(canvasVideos);
    persistChangedPositions(canvasVoices);
    persistChangedPositions(floatingNotes);
  }, [
    canvasPositionById,
    canvasPhotos,
    canvasVideos,
    canvasVoices,
    floatingNotes,
  ]);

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
        try {
          const dayTasks = await taskRepository.getTasksByDate(selectedDate);
          if (isMounted && dayTasks.length > 0) {
            setTasks(dayTasks);
            setShowChecklist(true);
          }
        } catch {
          // Ignore when tasks repository isn't mocked in isolated screen tests
        }

        const memory = await localMemoryRepository.getMemoryByDate(selectedDate);
        if (memory && isMounted) {
          try {
            const memoryTags = await organizationRepository.getTagsForMemory(memory.id);
            if (isMounted) setTagsText(memoryTags.join(', '));
          } catch {
            // Organization tables may be unavailable in isolated route tests.
          }
          const items = await localMemoryRepository.getItemsByMemoryId(memory.id);
          const photos = items
            .filter((i) => i.item_type === 'photo' && i.media_path)
            .map((p, idx) => ({
              id: p.id,
              uri: p.thumbnail_path ?? p.media_path!,
              caption: p.text_content,
              x: p.pos_x ?? 420 + (idx % 2) * 185,
              y: p.pos_y ?? 42 + Math.floor(idx / 2) * 190,
            }));
          if (photos.length > 0) setCanvasPhotos(photos);

          const videos = items
            .filter((i) => i.item_type === 'video')
            .map((v, idx) => ({
              id: v.id,
              thumbnailUri: v.thumbnail_path ?? null,
              caption: v.text_content,
              durationSec: v.duration_sec ?? null,
              x: v.pos_x ?? 430 + (idx % 2) * 185,
              y: v.pos_y ?? 260 + idx * 175,
            }));
          if (videos.length > 0) setCanvasVideos(videos);

          const voices = items
            .filter((i) => i.item_type === 'voice')
            .map((a, idx) => ({
              id: a.id,
              caption: a.text_content,
              durationSec: a.duration_sec ?? null,
              x: a.pos_x ?? 430,
              y: a.pos_y ?? 480 + idx * 96,
            }));
          if (voices.length > 0) setCanvasVoices(voices);

          const floatNotes = items
            .filter(
              (i) => i.item_type === 'text' && i.item_meta?.includes('floating_note'),
            )
            .map((n, idx) => ({
              id: n.id,
              text: n.text_content || '',
              x: n.pos_x ?? 480,
              y: n.pos_y ?? 120 + idx * 110,
            }));
          if (floatNotes.length > 0) setFloatingNotes(floatNotes);

          const drawings = items
            .filter((i) => i.item_meta?.includes('"drawing"'))
            .map((d) => {
              try {
                const parsed = JSON.parse(d.item_meta || '{}') as {
                  width?: number;
                  height?: number;
                  strokes?: DrawingStroke[];
                };
                return {
                  id: d.id,
                  x: d.pos_x ?? 46,
                  y: d.pos_y ?? 340,
                  width: parsed.width ?? 320,
                  height: parsed.height ?? 240,
                  strokes: Array.isArray(parsed.strokes) ? parsed.strokes : [],
                };
              } catch {
                return null;
              }
            })
            .filter((x): x is NonNullable<typeof x> => Boolean(x));
          if (drawings.length > 0) setSavedDrawings(drawings);
        }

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

        if (memory && isMounted) {
          if (memory.title) setTitle(memory.title);
          if (memory.mood) setSelectedMood(memory.mood as MoodType);
          setIsHighlight(memory.is_highlight);

          const items = await localMemoryRepository.getItemsByMemoryId(memory.id);
          const textItem = items.find(
            (i) => i.item_type === 'text' && !i.item_meta?.includes('floating_note'),
          );
          if (textItem?.text_content) {
            setTextContent(textItem.text_content);
            const restoredSpans = parseRichSpansFromMeta(
              textItem.item_meta,
              textItem.text_content,
            );
            if (restoredSpans) {
              setRichSpans(restoredSpans);
            }
          }
        }
      } finally {
        isInitialLoadRef.current = false;
      }
    }

    void restoreExistingData();

    return () => {
      isMounted = false;
      aiAbortRef.current?.abort();
      if (autosaveTimeoutRef.current) {
        clearTimeout(autosaveTimeoutRef.current);
      }
    };
  }, [selectedDate]);

  // Reload canvas media when returning from voice/video recorders
  useFocusEffect(
    useCallback(() => {
      let active = true;
      async function refreshCanvasMedia() {
        try {
          const memory = await localMemoryRepository.getMemoryByDate(selectedDate);
          if (!memory || !active) return;
          if (memory.mood) setSelectedMood(memory.mood as MoodType);
          const items = await localMemoryRepository.getItemsByMemoryId(memory.id);
          if (!active) return;

          setCanvasPhotos(
            items
              .filter((i) => i.item_type === 'photo' && i.media_path)
              .map((p, idx) => ({
                id: p.id,
                uri: p.thumbnail_path ?? p.media_path!,
                caption: p.text_content,
                x: p.pos_x ?? 420 + (idx % 2) * 185,
                y: p.pos_y ?? 42 + Math.floor(idx / 2) * 190,
              })),
          );
          setCanvasVideos(
            items
              .filter((i) => i.item_type === 'video')
              .map((v, idx) => ({
                id: v.id,
                thumbnailUri: v.thumbnail_path ?? null,
                caption: v.text_content,
                durationSec: v.duration_sec ?? null,
                x: v.pos_x ?? 430 + (idx % 2) * 185,
                y: v.pos_y ?? 260 + idx * 175,
              })),
          );
          setCanvasVoices(
            items
              .filter((i) => i.item_type === 'voice')
              .map((a, idx) => ({
                id: a.id,
                caption: a.text_content,
                durationSec: a.duration_sec ?? null,
                x: a.pos_x ?? 430,
                y: a.pos_y ?? 480 + idx * 96,
              })),
          );
        } catch {
          // Graceful fallback
        }
      }
      void refreshCanvasMedia();
      return () => {
        active = false;
      };
    }, [selectedDate]),
  );

  const latestDraftRef = useRef({
    selectedDate,
    title,
    textContent,
    selectedMood,
    isHighlight,
    isLocked,
  });

  useEffect(() => {
    latestDraftRef.current = {
      selectedDate,
      title,
      textContent,
      selectedMood,
      isHighlight,
      isLocked,
    };
  }, [selectedDate, title, textContent, selectedMood, isHighlight, isLocked]);

  const executeAutosaveNow = useCallback(async () => {
    if (isInitialLoadRef.current || !isMountedRef.current) return;
    const snap = latestDraftRef.current;
    if (snap.isLocked) return;
    if (
      !snap.title.trim() &&
      !snap.textContent.trim() &&
      !snap.selectedMood &&
      !snap.isHighlight
    ) {
      return;
    }

    try {
      await draftRepository.saveDraft({
        id: `draft_${snap.selectedDate}`,
        date: snap.selectedDate,
        title: snap.title.trim() || null,
        mood: snap.selectedMood || null,
        text_content: snap.textContent || null,
        is_highlight: snap.isHighlight,
        updated_at: new Date().toISOString(),
      });
      if (isMountedRef.current) {
        setDraftStatus('Draft autosaved');
      }
    } catch {
      if (isMountedRef.current) {
        setDraftStatus('Autosave failed — tap Save');
      }
    }
  }, []);

  // Autosave draft on content change
  useEffect(() => {
    if (isInitialLoadRef.current || isLocked) return;

    if (autosaveTimeoutRef.current) {
      clearTimeout(autosaveTimeoutRef.current);
      autosaveTimeoutRef.current = null;
    }

    if (autosaveDebounceMs <= 0) {
      autosaveTimeoutRef.current = setTimeout(() => {
        void executeAutosaveNow();
      }, 0);
    } else {
      autosaveTimeoutRef.current = setTimeout(() => {
        void executeAutosaveNow();
      }, autosaveDebounceMs);
    }

    return () => {
      if (autosaveTimeoutRef.current) {
        clearTimeout(autosaveTimeoutRef.current);
        autosaveTimeoutRef.current = null;
      }
    };
  }, [autosaveDebounceMs, executeAutosaveNow, isLocked, selectedDate, title, textContent, selectedMood, isHighlight]);

  // Flush pending draft immediately when backgrounded/interrupted
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'inactive' || nextState === 'background') {
        if (autosaveTimeoutRef.current) {
          clearTimeout(autosaveTimeoutRef.current);
          autosaveTimeoutRef.current = null;
        }
        void executeAutosaveNow();
      }
    });
    return () => {
      sub.remove();
    };
  }, [executeAutosaveNow]);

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

  const handleGenerateAiResult = async () => {
    if (isGeneratingAiResult) return;
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setIsGeneratingAiResult(true);
    setAiEngineLabel('Working on this device...');
    try {
      const ocrText: string[] = [];
      if (aiUseOcr) {
        for (const photo of canvasPhotos) {
          const item = await localMemoryRepository.getItemById(photo.id);
          if (item?.ocr_text?.trim()) ocrText.push(item.ocr_text);
        }
      }
      const result = await runJournalAiAction(
        aiAction,
        {
          typedNotes: aiUseNotes ? [textContent] : [],
          ocrText,
          checklistItems: aiUseChecklist ? tasks.map((task) => task.title) : [],
        },
        {
          entryDate: selectedDate,
          signal: controller.signal,
          onProgress: (stage) => {
            if (!controller.signal.aborted && isMountedRef.current) {
              setAiEngineLabel(
                stage === 'loading'
                  ? 'Working: loading local model...'
                  : stage === 'generating'
                    ? 'Working: drafting suggestion...'
                    : 'Finishing...',
              );
            }
          },
        },
      );
      if (!isMountedRef.current) return;
      setAiResultText(result.text);
      setAiEngineLabel(
        result.status === 'disabled'
          ? 'Smart features paused in Settings'
          : result.engine === 'local_slm'
            ? `Ready · On-device (${result.modelId})`
            : `${result.statusMessage} · review before applying`,
      );
    } catch (error) {
      if (isMountedRef.current) {
        setAiEngineLabel('Failed to generate suggestion. Your note is untouched.');
      }
      Alert.alert(
        'AI helper unavailable',
        error instanceof Error ? error.message : 'Could not read the selected journal sources.',
      );
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
      }
      if (isMountedRef.current) {
        setIsGeneratingAiResult(false);
      }
    }
  };

  const handleCancelAiResult = () => {
    aiAbortRef.current?.abort();
    void localAiManager.cancelActiveInference();
    setIsGeneratingAiResult(false);
    setAiEngineLabel('Cancelled.');
  };

  const handleApplyAiResult = async () => {
    if (!aiResultText.trim()) return;
    if (aiAction === 'title_tags') {
      const suggestedTitle = aiResultText.match(/^Title:\s*(.+)$/im)?.[1]?.trim();
      const suggestedTags = aiResultText.match(/^Tags:\s*(.*)$/im)?.[1];
      if (suggestedTitle) setTitle(suggestedTitle.slice(0, 100));
      if (suggestedTags) {
        setTagsText(
          suggestedTags
            .split(',')
            .map((tag) => tag.trim().replace(/^#/, ''))
            .filter(Boolean)
            .join(', '),
        );
      }
      if (!suggestedTitle && !suggestedTags) {
        setTextContent((current) => `${current.trim()}\n\n${aiResultText.trim()}`.trim());
      }
    } else if (aiAction === 'tasks_dates') {
      const taskLines = aiResultText.match(/^\s*[•*-]\s+(.+)$/gm) ?? [];
      const possibleTasks = taskLines
        .map((line) => line.replace(/^\s*[•*-]\s+/, '').trim())
        .filter((line) => line && !/^none found$/i.test(line));
      if (possibleTasks.length > 0) {
        const existing = new Set(tasks.map((task) => task.title.toLowerCase()));
        for (const taskTitle of possibleTasks) {
          if (existing.has(taskTitle.toLowerCase())) continue;
          const task = await taskRepository.createTask({
            date: selectedDate,
            title: taskTitle,
            orderIndex: tasks.length + possibleTasks.indexOf(taskTitle),
          });
          setTasks((current) => [...current, task]);
        }
      } else {
        setTextContent((current) => `${current.trim()}\n\n${aiResultText.trim()}`.trim());
      }
    } else {
      setTextContent((current) => `${current.trim()}\n\n${aiResultText.trim()}`.trim());
    }
    setIsAiModalOpen(false);
  };

  const handleSave = async () => {
    if (isLocked) {
      Alert.alert(
        'Memory Locked',
        'Memories older than 30 days are locked and cannot be edited.',
      );
      return;
    }

    if (
      !selectedMood &&
      !title.trim() &&
      !tagsText.trim() &&
      !textContent.trim() &&
      canvasPhotos.length === 0 &&
      canvasVideos.length === 0 &&
      canvasVoices.length === 0 &&
      floatingNotes.length === 0 &&
      tasks.length === 0
    ) {
      Alert.alert(
        'Empty Memory',
        'Please write something or attach a photo, video, voice note, or task before saving.',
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
        mood: selectedMood || existingMem?.mood || null,
        place_name: existingMem?.place_name || null,
        latitude: existingMem?.latitude ?? null,
        longitude: existingMem?.longitude ?? null,
        is_highlight: isHighlight,
        is_pinned: existingMem?.is_pinned ?? false,
        sync_status: 'pending_insert',
        created_at: existingMem?.created_at || now,
        updated_at: now,
      };

      await localMemoryRepository.saveMemory(memoryRecord);
      await organizationRepository.setMemoryTags(
        memoryId,
        tagsText.split(',').map((tag) => tag.trim()).filter(Boolean),
      );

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
        const existingTextItem = existingItems.find(
          (i) => i.item_type === 'text' && !i.item_meta?.includes('floating_note'),
        );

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
          item_meta: mergeRichSpansIntoMeta(existingTextItem?.item_meta, richSpans),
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

      // Persist freeform "Write Anywhere" floating ink notes if created
      for (let i = 0; i < floatingNotes.length; i++) {
        const fn = floatingNotes[i];
        if (!fn.text.trim()) continue;
        await localMemoryRepository.saveItem({
          id: fn.id,
          memory_id: memoryId,
          item_type: 'text',
          text_content: fn.text.trim(),
          media_path: null,
          latitude: null,
          longitude: null,
          place_name: null,
          pos_x: fn.x,
          pos_y: fn.y,
          item_meta: JSON.stringify({ kind: 'floating_note' }),
          order_index: i + 10,
          sync_status: 'synced',
          created_at: now,
          updated_at: now,
        });
      }

      await draftRepository.deleteDraft(selectedDate);
      void syncWorker.triggerSync();
      haptics.success();
      router.back();
    } catch {
      Alert.alert('Save Error', 'Failed to save memory. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const ensureWritableMemory = async (): Promise<LocalMemory> => {
    let mem = await localMemoryRepository.getMemoryByDate(selectedDate);
    if (!mem) {
      const now = new Date().toISOString();
      mem = {
        id: crypto.generateUUID(),
        owner_id: user?.id || 'offline_user',
        date: selectedDate,
        title: title.trim() || null,
        mood: selectedMood || null,
        is_highlight: isHighlight,
        sync_status: 'synced',
        created_at: now,
        updated_at: now,
      };
      await localMemoryRepository.saveMemory(mem);
    }
    return mem;
  };

  const handleAddCanvasPhoto = async () => {
    if (isLocked) return;
    haptics.selection();
    try {
      const picked = await imagePicker.launchImageLibraryAsync();
      if (!picked?.uri) return;

      const mem = await ensureWritableMemory();

      const autoCaption = generateAutoPhotoCaption({
        title: title.trim() || mem.title,
        mood: selectedMood || mem.mood,
        noteText: textContent,
        date: selectedDate,
      });

      const queued = await photoUploadQueue.queuePhoto({
        ownerId: user?.id || 'local_user',
        memoryId: mem.id,
        uri: picked.uri,
        caption: autoCaption,
        origin: 'gallery',
        assetId: picked.assetId ?? null,
        fileSize: picked.fileSize,
        mimeType: picked.mimeType,
      });

      if (queued.success && queued.itemId) {
        const nextX = 420 + (canvasPhotos.length % 2) * 185;
        const nextY = 42 + Math.floor(canvasPhotos.length / 2) * 190;
        await localMemoryRepository.updateItemCanvasPosition(queued.itemId, nextX, nextY);
        setCanvasPhotos((prev) => [
          ...prev,
          {
            id: queued.itemId!,
            uri: queued.localUri || picked.uri,
            caption: autoCaption,
            x: nextX,
            y: nextY,
          },
        ]);
      }
    } catch {
      Alert.alert('Photo Notice', 'Could not attach photo onto sheet.');
    }
  };

  const handleAddCanvasVideo = async () => {
    if (isLocked) return;
    haptics.selection();
    try {
      const picked = await imagePicker.launchVideoLibraryAsync({ maxDurationSec: 300 });
      if (!picked?.uri) return;

      let mem = await localMemoryRepository.getMemoryByDate(selectedDate);
      const now = new Date().toISOString();
      if (!mem) {
        mem = {
          id: crypto.generateUUID(),
          owner_id: user?.id || 'offline_user',
          date: selectedDate,
          title: title.trim() || null,
          mood: selectedMood || null,
          is_highlight: isHighlight,
          sync_status: 'synced',
          created_at: now,
          updated_at: now,
        };
        await localMemoryRepository.saveMemory(mem);
      }

      const queued = await photoUploadQueue.queueVideo({
        ownerId: user?.id || 'local_user',
        memoryId: mem.id,
        uri: picked.uri,
        durationSec: picked.durationSec ?? null,
        origin: 'gallery',
        assetId: picked.assetId ?? null,
        fileSize: picked.fileSize,
        mimeType: picked.mimeType,
      });

      if (queued.success && queued.itemId) {
        const nextX = 430 + (canvasVideos.length % 2) * 185;
        const nextY = 260 + canvasVideos.length * 175;
        await localMemoryRepository.updateItemCanvasPosition(queued.itemId, nextX, nextY);
        setCanvasVideos((prev) => [
          ...prev,
          {
            id: queued.itemId!,
            thumbnailUri: queued.thumbnailPath ?? null,
            durationSec: picked.durationSec ?? null,
            x: nextX,
            y: nextY,
          },
        ]);
      }
    } catch {
      Alert.alert('Video Notice', 'Could not attach video onto sheet.');
    }
  };

  const handleAddCanvasVoice = () => {
    if (isLocked) return;
    haptics.selection();
    router.push({
      pathname: '/voice' as any,
      params: { date: selectedDate },
    });
  };

  const handleAddFloatingNote = () => {
    if (isLocked) return;
    haptics.selection();
    setIsPlacingNote(true);
  };

  const currentActiveStyle: RichTextStyle = useMemo(
    () => ({
      fontId: journalFont.id,
      inkColorId: journalFont.inkColorId,
      penTipId: journalFont.penTipId,
      bold: activeBold,
      italic: activeItalic,
      highlight: journalFont.penTip.highlightBand,
    }),
    [
      journalFont.id,
      journalFont.inkColorId,
      journalFont.penTipId,
      journalFont.penTip.highlightBand,
      activeBold,
      activeItalic,
    ],
  );

  const hasMixedRichStyles = useMemo(() => {
    if (richSpans.length > 1) return true;
    const only = richSpans[0];
    if (!only) return false;
    return Boolean(
      only.bold ||
        only.italic ||
        only.highlight ||
        (only.fontId && only.fontId !== journalFont.id) ||
        (only.inkColorId && only.inkColorId !== journalFont.inkColorId) ||
        (only.penTipId && only.penTipId !== journalFont.penTipId),
    );
  }, [richSpans, journalFont.id, journalFont.inkColorId, journalFont.penTipId]);

  const handleBodyTextChange = (nextText: string) => {
    const baseStyle: RichTextStyle = {
      fontId: journalFont.id,
      inkColorId: journalFont.inkColorId,
      penTipId: journalFont.penTipId,
      bold: activeBold,
      italic: activeItalic,
      highlight: journalFont.penTip.highlightBand,
    };
    let updated = applyTextDiff(richSpans, textContent, nextText, baseStyle);
    const lastChar = nextText.slice(-1);
    if (
      autoFormatEnabled &&
      nextText.length > textContent.length &&
      /[\s.!?"”\n]/.test(lastChar)
    ) {
      updated = autoFormatRichSpans(updated, nextText, baseStyle);
    }
    setRichSpans(updated);
    setTextContent(nextText);
  };

  const applyStylePatchToSelection = (patch: Partial<RichTextStyle>) => {
    if (!textContent) return;
    const { spans } = applyStyleToSelectionOrWord(
      richSpans,
      textContent,
      selection.start,
      selection.end,
      patch,
      currentActiveStyle,
    );
    setRichSpans(spans);
  };

  const handleSelectFont = (fontId: JournalFontId) => {
    void journalFont.setJournalFont(fontId);
    applyStylePatchToSelection({ fontId });
  };

  const handleSelectPenTip = (penTipId: PenTipId) => {
    void journalFont.setPenTip(penTipId);
    const tip = getPenTipOption(penTipId);
    applyStylePatchToSelection({ penTipId, highlight: tip.highlightBand });
  };

  const handleSelectInkColor = (inkColorId: InkColorId) => {
    void journalFont.setInkColor(inkColorId);
    applyStylePatchToSelection({ inkColorId });
  };

  const handleToggleBold = () => {
    const next = !activeBold;
    setActiveBold(next);
    applyStylePatchToSelection({ bold: next });
  };

  const handleToggleItalic = () => {
    const next = !activeItalic;
    setActiveItalic(next);
    applyStylePatchToSelection({ italic: next });
  };

  const handleToggleAutoFormat = () => {
    const next = !autoFormatEnabled;
    setAutoFormatEnabled(next);
    if (next && textContent) {
      setRichSpans(autoFormatRichSpans(richSpans, textContent, currentActiveStyle));
    }
  };

  const liveSpark = useMemo(() => {
    if (isSparkDismissed || isLocked) return null;
    return generateLiveWritingSuggestion({
      text: textContent,
      title,
      mood: selectedMood,
      photoCaptions: canvasPhotos.map((p) => p.caption ?? '').filter(Boolean),
    });
  }, [isSparkDismissed, isLocked, textContent, title, selectedMood, canvasPhotos]);

  const handleGenerateScrapbookSpread = () => {
    if (isLocked) return;
    haptics.selection();
    const plan = generateUniqueScrapbookLayout({
      date: selectedDate,
      title,
      noteText: textContent,
      mood: selectedMood,
      photos: canvasPhotos.map((p) => ({ id: p.id, caption: p.caption })),
      previousTemplateId: scrapbookSpread?.templateId ?? null,
      minStartY: minimumCanvasItemY,
    });
    setScrapbookSpread(plan);

    if (plan.photoPlacements.length > 0) {
      const byId = new Map(plan.photoPlacements.map((p) => [p.id, p]));
      setCanvasPhotos((prev) =>
        prev.map((photo) => {
          const placed = byId.get(photo.id);
          if (!placed) return photo;
          void localMemoryRepository.updateItemCanvasPosition(photo.id, placed.x, placed.y);
          return {
            ...photo,
            x: placed.x,
            y: placed.y,
            caption: photo.caption || placed.autoCaption,
          };
        }),
      );
    }

    if (plan.notePlacements.length > 0) {
      const firstNote = plan.notePlacements[0];
      setFloatingNotes((prev) => [
        ...prev,
        {
          id: crypto.generateUUID(),
          text: firstNote.text,
          x: firstNote.x,
          y: firstNote.y,
        },
      ]);
    }
  };

  const handlePlaceFloatingNote = (x: number, y: number) => {
    setFloatingNotes((prev) => [
      ...prev,
      { id: crypto.generateUUID(), text: '', x: Math.max(46, x - 88), y: Math.max(40, y - 32) },
    ]);
    setIsPlacingNote(false);
  };

  const dropFloatingNoteNow = () => {
    if (isLocked) return;
    haptics.selection();
    const x = Math.max(56, Math.round(canvasViewport.scrollX / Math.max(0.5, zoomScale)) + 64);
    const y = Math.max(120, Math.round(canvasViewport.scrollY / Math.max(0.5, zoomScale)) + 140);
    setFloatingNotes((prev) => [
      ...prev,
      { id: crypto.generateUUID(), text: '', x, y },
    ]);
    setIsPlacingNote(false);
  };

  const handleAddTask = async (taskTitle: string, habitKey: string | null) => {
    const created = await taskRepository.createTask({
      date: selectedDate,
      title: taskTitle,
      habitKey,
      orderIndex: tasks.length,
    });
    setTasks((prev) => [...prev, created]);
  };

  const handleToggleTask = async (taskId: string) => {
    const updated = await taskRepository.toggleTask(taskId);
    if (updated) {
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
    }
  };

  const handleAddStickerCutout = async () => {
    if (isLocked || !isFeatureEnabled('stickerCutouts')) return;
    try {
      const picked = await imagePicker.launchImageLibraryAsync();
      if (!picked?.uri) return;
      haptics.selection();
      const mem = await ensureWritableMemory();
      const { uri: stickerUri } = await createStickerFromImage({
        sourceUri: picked.uri,
      });
      const itemId = crypto.generateUUID();
      const now = new Date().toISOString();
      const nextX = 430 + (canvasPhotos.length % 2) * 185;
      const nextY = 80 + canvasPhotos.length * 160;
      await localMemoryRepository.saveItem({
        id: itemId,
        memory_id: mem.id,
        item_type: 'photo',
        text_content: 'Sticker cutout',
        media_path: stickerUri,
        media_source: 'app_folder',
        latitude: null,
        longitude: null,
        place_name: null,
        pos_x: nextX,
        pos_y: nextY,
        item_meta: JSON.stringify({ kind: 'sticker', width: 132, height: 132, rotationDeg: -2, zIndex: 8 }),
        order_index: canvasPhotos.length,
        sync_status: 'synced',
        created_at: now,
        updated_at: now,
      });
      setCanvasPhotos((prev) => [
        ...prev,
        { id: itemId, uri: stickerUri, caption: 'Sticker cutout', x: nextX, y: nextY },
      ]);
    } catch {
      Alert.alert('Sticker Cutout', 'Could not create cutout sticker.');
    }
  };

  const drawingPenWidth = journalFont.penTip.strokeWidth;
  const drawingPenOpacity = journalFont.penTip.strokeOpacity;

  const handleStrokeGrant = (x: number, y: number) => {
    if (drawingTool === 'eraser') {
      setDrawingStrokes((prev) => eraseStrokesNearPoint(prev, x, y, 18));
    } else {
      const pt = [{ x, y }];
      activePointsRef.current = pt;
      setActiveStrokePoints(pt);
    }
  };

  const handleStrokeMove = (x: number, y: number) => {
    if (drawingTool === 'eraser') {
      setDrawingStrokes((prev) => eraseStrokesNearPoint(prev, x, y, 18));
    } else {
      const next = [...activePointsRef.current, { x, y }];
      activePointsRef.current = next;
      setActiveStrokePoints(next);
    }
  };

  const handleStrokeRelease = () => {
    if (drawingTool === 'pen' && activePointsRef.current.length > 0) {
      const d = pointsToSvgPath(activePointsRef.current);
      const pts = [...activePointsRef.current];
      setDrawingStrokes((prev) => [
        ...prev,
        {
          d,
          color: journalFont.inkColor,
          strokeWidth: drawingPenWidth,
          strokeOpacity: drawingPenOpacity,
          points: pts,
        },
      ]);
      setRedoStrokes([]);
      activePointsRef.current = [];
      setActiveStrokePoints([]);
    }
  };

  const handleSaveDrawingToCanvas = async () => {
    if (isLocked || drawingStrokes.length === 0) {
      setIsDrawingOpen(false);
      return;
    }
    const mem = await ensureWritableMemory();
    const itemId = crypto.generateUUID();
    const now = new Date().toISOString();
    const width = SHEET_BASE_WIDTH;
    const height = sheetHeight;
    const posX = 0;
    const posY = 0;
    const strokesPayload = drawingStrokes.map(({ d, color, strokeWidth, strokeOpacity }) => ({
      d,
      color,
      strokeWidth,
      strokeOpacity,
    }));
    await localMemoryRepository.saveItem({
      id: itemId,
      memory_id: mem.id,
      item_type: 'photo',
      text_content: 'Ink drawing',
      media_path: null,
      latitude: null,
      longitude: null,
      place_name: null,
      pos_x: posX,
      pos_y: posY,
      item_meta: JSON.stringify({
        kind: 'drawing',
        width,
        height,
        zIndex: 10,
        strokes: strokesPayload,
      }),
      order_index: savedDrawings.length,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });
    setSavedDrawings((prev) => [
      ...prev,
      { id: itemId, x: posX, y: posY, width, height, strokes: strokesPayload },
    ]);
    setDrawingStrokes([]);
    setRedoStrokes([]);
    setIsDrawingOpen(false);
    haptics.success();
  };

  const handleDeleteTask = async (taskId: string) => {
    await taskRepository.deleteTask(taskId);
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const handleApplyDayTemplate = async (spec: DayTemplateSpec) => {
    if (isLocked) return;
    haptics.selection();
    if (!title.trim()) setTitle(spec.suggestedTitle);
    setTextContent((prev) =>
      prev.trim() ? `${prev.trimEnd()}\n\n${spec.bodyTemplate}` : spec.bodyTemplate,
    );
    if (!selectedMood) setSelectedMood(spec.suggestedMood);
    const existingTagTokens = tagsText
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const mergedTags = Array.from(new Set([...existingTagTokens, ...spec.suggestedTags]));
    setTagsText(mergedTags.join(', '));
    setShowChecklist(true);
    for (const defaultTask of spec.checklistDefaults) {
      if (!tasks.some((t) => t.title.toLowerCase() === defaultTask.toLowerCase())) {
        await handleAddTask(defaultTask, null);
      }
    }
    setIsTemplatesModalOpen(false);
  };

  const handleOpenRelatedMemories = async () => {
    setIsRelatedModalOpen(true);
    setLoadingRelated(true);
    try {
      const [allMemories, allItems, sealedIds, existingMem] = await Promise.all([
        localMemoryRepository.getAllMemories(),
        localMemoryRepository.getAllItems(),
        capsulesRepository.getSealedMemoryIds(),
        localMemoryRepository.getMemoryByDate(selectedDate),
      ]);
      const itemsMap = new Map<string, LocalMemoryItem[]>();
      for (const it of allItems) {
        const list = itemsMap.get(it.memory_id);
        if (list) list.push(it);
        else itemsMap.set(it.memory_id, [it]);
      }
      const queryDraft = [title, textContent, tagsText].filter(Boolean).join(' ');
      const matches = await findRelatedMemories({
        db: localDb,
        currentMemoryId: existingMem?.id ?? null,
        currentDate: selectedDate,
        draftText: queryDraft,
        allMemories,
        itemsByMemoryId: itemsMap,
        sealedMemoryIds: sealedIds,
        limit: 4,
      });
      setRelatedMemories(matches);
    } catch {
      setRelatedMemories([]);
    } finally {
      setLoadingRelated(false);
    }
  };

  const isBoxInViewport = useCallback(
    (boxX: number, boxY: number, boxW: number, boxH: number) => {
      if (canvasViewport.width <= 0 || canvasViewport.height <= 0) {
        return true;
      }
      const scale = Math.max(0.45, zoomScale);
      const overscan = 240;
      const viewLeft = canvasViewport.scrollX / scale - overscan;
      const viewTop = canvasViewport.scrollY / scale - overscan;
      const viewRight = (canvasViewport.scrollX + canvasViewport.width) / scale + overscan;
      const viewBottom = (canvasViewport.scrollY + canvasViewport.height) / scale + overscan;
      return (
        boxX + boxW >= viewLeft &&
        boxX <= viewRight &&
        boxY + boxH >= viewTop &&
        boxY <= viewBottom
      );
    },
    [canvasViewport.height, canvasViewport.scrollX, canvasViewport.scrollY, canvasViewport.width, zoomScale],
  );

  const formattedDate = format(parseISO(selectedDate), 'EEE, MMM d, yyyy');

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top Navigation Bar: cleanly [X] + Date + [Save] so Save never clips */}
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
                  fontFamily: theme.fonts.uiBold,
                },
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {formattedDate}
            </Text>
            {draftStatus && (
              draftStatus === 'Draft saved' || draftStatus === 'Draft autosaved' ? (
                <AnimatedSaveStamp visible label={draftStatus} />
              ) : (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.draftStatusText,
                    {
                      color: draftStatus.includes('failed')
                        ? theme.colors.danger
                        : theme.colors.onSurfaceMuted,
                      fontFamily: theme.fonts.ui,
                    },
                  ]}
                >
                  {draftStatus}
                </Text>
              )
            )}
          </View>

          <View style={styles.topRightActions}>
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

        {/* Scrollable Secondary Action Ribbon */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={[
            styles.writeActionRibbon,
            {
              backgroundColor: theme.colors.surface,
              borderBottomColor: theme.colors.outline,
            },
          ]}
          contentContainerStyle={styles.writeActionRibbonContent}
        >
          {!isLocked && isFeatureEnabled('templatesAndFocus') && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open day templates"
              onPress={() => setIsTemplatesModalOpen(true)}
              style={[
                styles.ribbonPill,
                { backgroundColor: theme.colors.background, borderColor: theme.colors.outline },
              ]}
            >
              <Ionicons name="document-text-outline" size={16} color={theme.colors.onSurface} />
              <Text style={[styles.ribbonPillText, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium }]}>
                Templates
              </Text>
            </Pressable>
          )}

          {isFeatureEnabled('echoes') && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open related memories"
              onPress={() => void handleOpenRelatedMemories()}
              style={[
                styles.ribbonPill,
                { backgroundColor: theme.colors.background, borderColor: theme.colors.outline },
              ]}
            >
              <Ionicons name="albums-outline" size={16} color={theme.colors.primary} />
              <Text style={[styles.ribbonPillText, { color: theme.colors.primary, fontFamily: theme.fonts.uiMedium }]}>
                Related
              </Text>
            </Pressable>
          )}

          {!isLocked && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Scribble directly on page"
              onPress={() => {
                setDrawingStrokes([]);
                setRedoStrokes([]);
                setDrawingTool('pen');
                setIsDrawingOpen((v) => !v);
              }}
              style={[
                styles.ribbonPill,
                {
                  backgroundColor: isDrawingOpen
                    ? theme.colors.primary
                    : theme.colors.background,
                  borderColor: theme.colors.outline,
                },
              ]}
            >
              <Ionicons
                name="brush-outline"
                size={16}
                color={isDrawingOpen ? theme.colors.onPrimary : theme.colors.onSurface}
              />
              <Text
                style={[
                  styles.ribbonPillText,
                  {
                    color: isDrawingOpen ? theme.colors.onPrimary : theme.colors.onSurface,
                    fontFamily: theme.fonts.uiMedium,
                  },
                ]}
              >
                Scribble
              </Text>
            </Pressable>
          )}

          {!isLocked && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Write anywhere on page"
              onPress={dropFloatingNoteNow}
              style={[
                styles.ribbonPill,
                { backgroundColor: theme.colors.background, borderColor: theme.colors.outline },
              ]}
            >
              <Ionicons name="create-outline" size={16} color={theme.colors.onSurface} />
              <Text
                style={[
                  styles.ribbonPillText,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                Write Anywhere
              </Text>
            </Pressable>
          )}

          {!isLocked && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Generate unique AI scrapbook layout"
              onPress={handleGenerateScrapbookSpread}
              style={[
                styles.ribbonPill,
                {
                  backgroundColor: scrapbookSpread
                    ? theme.colors.notebook.highlight
                    : theme.colors.background,
                  borderColor: theme.colors.notebook.violet,
                },
              ]}
            >
              <Ionicons name="color-wand-outline" size={16} color={theme.colors.notebook.violet} />
              <Text style={[styles.ribbonPillText, { color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiMedium }]}>
                AI Scrapbook
              </Text>
            </Pressable>
          )}

          {!isLocked && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open local AI writing tools"
              onPress={() => {
                setAiResultText('');
                setIsAiModalOpen(true);
              }}
              style={[
                styles.ribbonPill,
                { backgroundColor: theme.colors.background, borderColor: theme.colors.notebook.violet },
              ]}
            >
              <Ionicons name="sparkles-outline" size={16} color={theme.colors.notebook.violet} />
              <Text style={[styles.ribbonPillText, { color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiMedium }]}>
                AI Assist
              </Text>
            </Pressable>
          )}

          {!isLocked && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isHighlight ? 'Memory highlighted' : 'Mark as highlight'}
              onPress={() => {
                haptics.selection();
                setIsHighlight(!isHighlight);
              }}
              style={[
                styles.ribbonPill,
                {
                  backgroundColor: isHighlight
                    ? theme.colors.notebook.highlight
                    : theme.colors.background,
                  borderColor: isHighlight ? theme.colors.inkOutline : theme.colors.outline,
                },
              ]}
            >
              <Ionicons
                name={isHighlight ? 'star' : 'star-outline'}
                size={16}
                color={
                  isHighlight
                    ? theme.colors.notebook.highlightInk
                    : theme.colors.onSurfaceMuted
                }
              />
              <Text
                style={[
                  styles.ribbonPillText,
                  {
                    color: isHighlight
                      ? theme.colors.notebook.highlightInk
                      : theme.colors.onSurface,
                    fontFamily: theme.fonts.uiMedium,
                  },
                ]}
              >
                {isHighlight ? 'Starred' : 'Highlight'}
              </Text>
            </Pressable>
          )}
        </ScrollView>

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

        {/* Clean Sticky Prompt Above Ruled Sheet (keeps ruled lines phase-aligned) */}
        {promptBanner && (
          <View style={styles.promptBannerOuter}>
            <PaperNote withTape accentEdge="pink" style={styles.promptBannerWrapper}>
              <View style={styles.promptBannerRow}>
                <Text
                  style={[
                    styles.promptBannerText,
                    {
                      color: theme.colors.onSurface,
                      fontFamily: journalFont.fontFamily,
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
          </View>
        )}

        {liveSpark && (
          <View
            style={{
              marginHorizontal: 14,
              marginTop: 6,
              marginBottom: 4,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderWidth: 1,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.sm,
              backgroundColor: theme.colors.surface,
              gap: 6,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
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
                  {liveSpark.prompt}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss AI suggestion"
                onPress={() => setIsSparkDismissed(true)}
                hitSlop={8}
              >
                <Ionicons name="close" size={14} color={theme.colors.onSurfaceMuted} />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Insert AI continuation draft"
                onPress={() => {
                  const sep =
                    textContent.length > 0 && !/\s$/.test(textContent) ? ' ' : '';
                  handleBodyTextChange(`${textContent}${sep}${liveSpark.continuation}`);
                }}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: theme.radii.full,
                  borderWidth: 1,
                  borderColor: theme.colors.notebook.violet,
                  backgroundColor: theme.colors.background,
                }}
              >
                <Text style={{ color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiSemiBold, fontSize: 11 }}>
                  + Continue writing
                </Text>
              </Pressable>
              {liveSpark.suggestedTags.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add suggested tags"
                  onPress={() => {
                    const existing = tagsText
                      .split(',')
                      .map((t) => t.trim().toLowerCase())
                      .filter(Boolean);
                    const merged = Array.from(
                      new Set([...existing, ...liveSpark.suggestedTags]),
                    );
                    setTagsText(merged.join(', '));
                  }}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: theme.radii.full,
                    borderWidth: 1,
                    borderColor: theme.colors.outline,
                    backgroundColor: theme.colors.background,
                  }}
                >
                  <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium, fontSize: 11 }}>
                    + Tags: {liveSpark.suggestedTags.join(', ')}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        )}

        {scrapbookSpread && (
          <View
            style={{
              marginHorizontal: 14,
              marginTop: 4,
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: theme.radii.sm,
              borderWidth: 1,
              borderColor: theme.colors.notebook.violet,
              backgroundColor: theme.colors.surfaceVariant,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold, fontSize: 12 }}>
              {scrapbookSpread.templateName} · {scrapbookSpread.editionLabel}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Shuffle another scrapbook template"
              onPress={handleGenerateScrapbookSpread}
              hitSlop={8}
            >
              <Text style={{ color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>
                New Style
              </Text>
            </Pressable>
          </View>
        )}

        {/* Huge OneNote-Style 2D Scrollable & Pinch-Zoomable Physical Sheet */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollOuterContent}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={!isDraggingCanvasItem && !isPinching && !isDrawingOpen}
          nestedScrollEnabled
          showsVerticalScrollIndicator
          scrollEventThrottle={32}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setCanvasViewport((prev) =>
              prev.width === width && prev.height === height
                ? prev
                : { ...prev, width, height },
            );
          }}
          onScroll={(e) => {
            const scrollY = e.nativeEvent.contentOffset.y;
            setCanvasViewport((prev) =>
              Math.abs(prev.scrollY - scrollY) < 12 ? prev : { ...prev, scrollY },
            );
          }}
        >
          <ScrollView
            horizontal
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            scrollEnabled={!isDraggingCanvasItem && !isPinching && !isDrawingOpen}
            showsHorizontalScrollIndicator
            scrollEventThrottle={32}
            onScroll={(e) => {
              const scrollX = e.nativeEvent.contentOffset.x;
              setCanvasViewport((prev) =>
                Math.abs(prev.scrollX - scrollX) < 12 ? prev : { ...prev, scrollX },
              );
            }}
            contentContainerStyle={{
              width: Math.round(SHEET_BASE_WIDTH * zoomScale),
              height: Math.round(sheetHeight * zoomScale),
            }}
          >
            <View
              testID="journal-pinch-canvas"
              accessibilityLabel="Pinchable notebook paper canvas"
              onStartShouldSetResponderCapture={(e) =>
                (e.nativeEvent.touches?.length ?? 0) >= 2
              }
              onMoveShouldSetResponderCapture={(e) =>
                (e.nativeEvent.touches?.length ?? 0) >= 2
              }
              onResponderGrant={(e) => {
                const touches = e.nativeEvent.touches;
                if (touches && touches.length >= 2) {
                  pinchInitialDistRef.current = Math.hypot(
                    touches[0].pageX - touches[1].pageX,
                    touches[0].pageY - touches[1].pageY,
                  );
                  pinchInitialScaleRef.current = zoomScale;
                  setIsPinching(true);
                }
              }}
              onResponderMove={(e) => {
                const touches = e.nativeEvent.touches;
                if (touches && touches.length >= 2) {
                  const dist = Math.hypot(
                    touches[0].pageX - touches[1].pageX,
                    touches[0].pageY - touches[1].pageY,
                  );
                  if (pinchInitialDistRef.current && pinchInitialDistRef.current > 10) {
                    const ratio = dist / pinchInitialDistRef.current;
                    const next = Math.min(
                      2.5,
                      Math.max(0.45, pinchInitialScaleRef.current * ratio),
                    );
                    setZoomScale(Math.round(next * 100) / 100);
                  } else {
                    pinchInitialDistRef.current = dist;
                    pinchInitialScaleRef.current = zoomScale;
                  }
                }
              }}
              onResponderRelease={() => {
                pinchInitialDistRef.current = null;
                setIsPinching(false);
              }}
              onResponderTerminate={() => {
                pinchInitialDistRef.current = null;
                setIsPinching(false);
              }}
              style={[
                styles.sheetScaledBox,
                {
                  width: SHEET_BASE_WIDTH,
                  height: sheetHeight,
                  transform: [
                    { translateX: (SHEET_BASE_WIDTH * (zoomScale - 1)) / 2 },
                    { translateY: (sheetHeight * (zoomScale - 1)) / 2 },
                    { scale: zoomScale },
                  ],
                },
              ]}
            >
              <NotebookBackground
                variant="fullNotebook"
                marginLeft={34}
                style={{ ...styles.notebookPage, height: sheetHeight }}
              >
                <View
                  testID="journal-page-content"
                  style={[styles.pageContent, { height: sheetHeight }]}
                  onStartShouldSetResponderCapture={() => isPlacingNote}
                  onResponderRelease={(event) => {
                    if (isPlacingNote) {
                      handlePlaceFloatingNote(
                        event.nativeEvent.locationX,
                        event.nativeEvent.locationY,
                      );
                    }
                  }}
                >
                  <View
                    style={styles.writingColumn}
                    onLayout={(event) =>
                      setWritingColumnHeight(event.nativeEvent.layout.height)
                    }
                  >
                    {/* Title Input aligned ON ruled line */}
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

                    <TextInput
                      accessibilityLabel="Memory tags"
                      style={[
                        styles.tagsInput,
                        {
                          color: theme.colors.onSurfaceMuted,
                          fontFamily: theme.fonts.ui,
                          borderBottomColor: theme.colors.outline,
                        },
                      ]}
                      placeholder="Tags · family, travel, ideas"
                      placeholderTextColor={theme.colors.onSurfaceMuted}
                      value={tagsText}
                      onChangeText={setTagsText}
                      maxLength={240}
                      returnKeyType="done"
                      editable={!isLocked}
                    />

                    {/* Body Editor baseline-aligned cleanly ON 28dp lines with per-word rich styling */}
                    <TextInput
                      ref={bodyInputRef}
                      style={[
                        styles.bodyInput,
                        {
                          color: journalFont.inkColor,
                          fontFamily: journalFont.fontFamily,
                          fontSize: journalFont.fontSize,
                          lineHeight: NOTEBOOK_LINE_HEIGHT,
                          paddingTop: journalFont.baselineOffset,
                          letterSpacing: journalFont.penTip.letterSpacing,
                          opacity: journalFont.penTip.inkOpacity,
                          textShadowColor:
                            journalFont.penTip.textShadowRadius > 0
                              ? journalFont.inkColor
                              : undefined,
                          textShadowRadius: journalFont.penTip.textShadowRadius,
                          textShadowOffset:
                            journalFont.penTip.textShadowRadius > 0
                              ? { width: 0.4, height: 0.4 }
                              : undefined,
                        },
                      ]}
                      placeholder="What happened today? Pinch anywhere to zoom, scroll freely, or drag photos, videos & voice memos onto the sheet..."
                      placeholderTextColor={theme.colors.onSurfaceMuted}
                      value={hasMixedRichStyles ? undefined : textContent}
                      onChangeText={handleBodyTextChange}
                      onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
                      multiline
                      scrollEnabled={false}
                      textAlignVertical="top"
                      editable={!isLocked}
                    >
                      {hasMixedRichStyles
                        ? richSpans.map((span, idx) => {
                            const spanFontId = span.fontId ?? journalFont.id;
                            const spanFontOpt = getJournalFontOption(spanFontId);
                            const spanTip = getPenTipOption(
                              span.penTipId ?? journalFont.penTipId,
                            );
                            const spanColor = span.inkColorId
                              ? theme.colors.notebook.inkColors[span.inkColorId]
                              : journalFont.inkColor;
                            const face = resolveJournalFontFace(
                              spanFontId,
                              span.bold,
                              span.italic,
                            );
                            const shadowR = face.emulateBold
                              ? Math.max(1.2, spanTip.textShadowRadius)
                              : spanTip.textShadowRadius;
                            return (
                              <Text
                                key={`span-${idx}`}
                                style={{
                                  color: spanColor,
                                  fontFamily: face.fontFamily,
                                  fontWeight: face.fontWeight,
                                  fontStyle: face.fontStyle,
                                  fontSize:
                                    spanFontOpt.fontSize + spanTip.fontSizeDelta,
                                  lineHeight: NOTEBOOK_LINE_HEIGHT,
                                  letterSpacing: spanTip.letterSpacing,
                                  backgroundColor:
                                    span.highlight || spanTip.highlightBand
                                      ? theme.colors.notebook.highlight
                                      : undefined,
                                  textShadowColor:
                                    shadowR > 0 ? spanColor : undefined,
                                  textShadowRadius: shadowR,
                                  textShadowOffset:
                                    shadowR > 0
                                      ? { width: 0.5, height: 0.4 }
                                      : undefined,
                                }}
                              >
                                {span.text}
                              </Text>
                            );
                          })
                        : null}
                    </TextInput>

                    {/* Physical Notebook To-Do Checklist & Habits */}
                    {(showChecklist || tasks.length > 0) && (
                      <NotebookChecklist
                        tasks={tasks}
                        editable={!isLocked}
                        onToggleTask={(id) => void handleToggleTask(id)}
                        onAddTask={(tTitle, habit) => void handleAddTask(tTitle, habit)}
                        onDeleteTask={(id) => void handleDeleteTask(id)}
                      />
                    )}
                  </View>

                  {/* Movable Scrapbook Polaroid Photos */}
                  {canvasPhotos.map((photo) => {
                    const px = canvasPositionById.get(photo.id)?.x ?? photo.x;
                    const py = canvasPositionById.get(photo.id)?.y ?? photo.y;
                    if (!isBoxInViewport(px, py, 168, 220)) return null;
                    return (
                    <DraggablePolaroid
                      key={photo.id}
                      id={photo.id}
                      uri={photo.uri}
                      caption={photo.caption}
                      x={px}
                      y={py}
                      zoomScale={zoomScale}
                      editable={!isLocked}
                      onDragStateChange={setIsDraggingCanvasItem}
                      onMoveEnd={(id, nx, ny) => {
                        setCanvasPhotos((prev) =>
                          prev.map((p) => (p.id === id ? { ...p, x: nx, y: ny } : p)),
                        );
                      }}
                      onDelete={(id) => {
                        setCanvasPhotos((prev) => prev.filter((p) => p.id !== id));
                        void localMemoryRepository.deleteItem(id);
                      }}
                    />
                    );
                  })}

                  {/* Movable Video Clip Cards */}
                  {canvasVideos.map((vid) => {
                    const vx = canvasPositionById.get(vid.id)?.x ?? vid.x;
                    const vy = canvasPositionById.get(vid.id)?.y ?? vid.y;
                    if (!isBoxInViewport(vx, vy, 168, 220)) return null;
                    return (
                    <DraggableVideoCard
                      key={vid.id}
                      id={vid.id}
                      thumbnailUri={vid.thumbnailUri}
                      caption={vid.caption}
                      durationSec={vid.durationSec}
                      x={vx}
                      y={vy}
                      zoomScale={zoomScale}
                      editable={!isLocked}
                      onDragStateChange={setIsDraggingCanvasItem}
                      onMoveEnd={(id, nx, ny) => {
                        setCanvasVideos((prev) =>
                          prev.map((v) => (v.id === id ? { ...v, x: nx, y: ny } : v)),
                        );
                      }}
                      onPress={() =>
                        router.push({
                          pathname: '/day/[date]' as any,
                          params: { date: selectedDate },
                        })
                      }
                      onDelete={(id) => {
                        setCanvasVideos((prev) => prev.filter((v) => v.id !== id));
                        void localMemoryRepository.deleteItem(id);
                      }}
                    />
                    );
                  })}

                  {/* Movable Voice Memo Cards */}
                  {canvasVoices.map((voice) => {
                    const ax = canvasPositionById.get(voice.id)?.x ?? voice.x;
                    const ay = canvasPositionById.get(voice.id)?.y ?? voice.y;
                    if (!isBoxInViewport(ax, ay, 210, 96)) return null;
                    return (
                    <DraggableVoiceCard
                      key={voice.id}
                      id={voice.id}
                      caption={voice.caption}
                      durationSec={voice.durationSec}
                      x={ax}
                      y={ay}
                      zoomScale={zoomScale}
                      editable={!isLocked}
                      onDragStateChange={setIsDraggingCanvasItem}
                      onMoveEnd={(id, nx, ny) => {
                        setCanvasVoices((prev) =>
                          prev.map((a) => (a.id === id ? { ...a, x: nx, y: ny } : a)),
                        );
                      }}
                      onPress={() =>
                        router.push({
                          pathname: '/day/[date]' as any,
                          params: { date: selectedDate },
                        })
                      }
                      onDelete={(id) => {
                        setCanvasVoices((prev) => prev.filter((a) => a.id !== id));
                        void localMemoryRepository.deleteItem(id);
                      }}
                    />
                    );
                  })}

                  {/* Floating "Write Anywhere & Everywhere" Ink Notes */}
                  {floatingNotes.map((note) => {
                    const nx = canvasPositionById.get(note.id)?.x ?? note.x;
                    const ny = canvasPositionById.get(note.id)?.y ?? note.y;
                    if (!isBoxInViewport(nx, ny, 220, 140)) return null;
                    return (
                    <DraggableInkNote
                      key={note.id}
                      id={note.id}
                      text={note.text}
                      x={nx}
                      y={ny}
                      zoomScale={zoomScale}
                      editable={!isLocked}
                      onDragStateChange={setIsDraggingCanvasItem}
                      onChangeText={(id, val) =>
                        setFloatingNotes((prev) =>
                          prev.map((n) => (n.id === id ? { ...n, text: val } : n)),
                        )
                      }
                      onMoveEnd={(id, nextX, nextY) => {
                        setFloatingNotes((prev) =>
                          prev.map((n) => (n.id === id ? { ...n, x: nextX, y: nextY } : n)),
                        );
                      }}
                      onDelete={(id) => {
                        setFloatingNotes((prev) => prev.filter((n) => n.id !== id));
                        void localMemoryRepository.deleteItem(id);
                      }}
                    />
                    );
                  })}

                  {/* Vector Freehand Drawings Saved on Sheet (Phase 4.6) */}
                  {savedDrawings.map((drawing) =>
                    !isBoxInViewport(
                      drawing.x,
                      drawing.y,
                      drawing.width,
                      drawing.height,
                    ) ? null : (
                    <View
                      key={drawing.id}
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        left: drawing.x,
                        top: drawing.y,
                        width: drawing.width,
                        height: drawing.height,
                      }}
                    >
                      <Svg width={drawing.width} height={drawing.height}>
                        {drawing.strokes.map((s, idx) => (
                          <Path
                            key={`${drawing.id}-st-${idx}`}
                            d={s.d}
                            stroke={s.color}
                            strokeWidth={s.strokeWidth}
                            strokeOpacity={s.strokeOpacity ?? 1}
                            fill="none"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}
                      </Svg>
                    </View>
                  ))}

                  {/* In-Place Direct Scribble Overlay directly on the ruled paper */}
                  {isDrawingOpen && (
                    <View
                      testID="in-place-scribble-overlay"
                      onStartShouldSetResponder={() => true}
                      onMoveShouldSetResponder={() => true}
                      onResponderGrant={(e) =>
                        handleStrokeGrant(
                          e.nativeEvent.locationX,
                          e.nativeEvent.locationY,
                        )
                      }
                      onResponderMove={(e) =>
                        handleStrokeMove(
                          e.nativeEvent.locationX,
                          e.nativeEvent.locationY,
                        )
                      }
                      onResponderRelease={handleStrokeRelease}
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        width: SHEET_BASE_WIDTH,
                        height: sheetHeight,
                        zIndex: 50,
                      }}
                    >
                      <Svg width={SHEET_BASE_WIDTH} height={sheetHeight}>
                        {drawingStrokes.map((s, idx) => (
                          <Path
                            key={`live-sketch-${idx}`}
                            d={s.d}
                            stroke={s.color}
                            strokeWidth={s.strokeWidth}
                            strokeOpacity={s.strokeOpacity ?? 1}
                            fill="none"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}
                        {activeStrokePoints.length > 0 && (
                          <Path
                            d={pointsToSvgPath(activeStrokePoints)}
                            stroke={journalFont.inkColor}
                            strokeWidth={drawingPenWidth}
                            strokeOpacity={drawingPenOpacity}
                            fill="none"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                      </Svg>
                    </View>
                  )}
                </View>
              </NotebookBackground>
            </View>
          </ScrollView>
        </ScrollView>

        {/* Bottom Dock: Pen Selection & Notebook Media Tools (Mood moved to Today tab) */}
        <View
          style={[
            styles.bottomControlsDock,
            {
              backgroundColor: theme.colors.surface,
              borderTopColor: theme.colors.outline,
            },
          ]}
        >
          {isPlacingNote && (
            <View style={styles.notePlacementHint}>
              <Text
                style={{
                  color: theme.colors.onSurface,
                  fontFamily: theme.fonts.uiMedium,
                  fontSize: 13,
                }}
              >
                Tap the paper where you want to write.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel note placement"
                onPress={() => setIsPlacingNote(false)}
                hitSlop={8}
              >
                <Text
                  style={{
                    color: theme.colors.primary,
                    fontFamily: theme.fonts.uiSemiBold,
                    fontSize: 13,
                  }}
                >
                  Cancel
                </Text>
              </Pressable>
            </View>
          )}
          {!isLocked && (
            <View style={styles.penBarContainer}>
              {isPenTrayOpen && (
                <AnimatedNotebookEntrance translateY={4}>
                  <View
                    style={[
                      styles.penTray,
                      theme.shadows.paper,
                      {
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    {/* Font Picker (Cool Journal Fonts — per-word or active cursor) */}
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.penTipsRow}
                    >
                      {journalFont.options.map((fontOpt) => {
                        const isSelected = journalFont.id === fontOpt.id;
                        return (
                          <Pressable
                            key={fontOpt.id}
                            accessibilityRole="button"
                            accessibilityLabel={`Select ${fontOpt.label} font`}
                            accessibilityState={{ selected: isSelected }}
                            onPress={() => handleSelectFont(fontOpt.id)}
                            style={[
                              styles.penTipPill,
                              {
                                backgroundColor: isSelected
                                  ? theme.colors.primary
                                  : theme.colors.surface,
                                borderColor: isSelected
                                  ? theme.colors.inkOutline
                                  : theme.colors.outline,
                                borderRadius: theme.radii.full,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                color: isSelected
                                  ? theme.colors.onPrimary
                                  : theme.colors.onSurface,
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

                    {/* Pen Tips + Per-Word Bold / Italic / Auto B/I */}
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.penTipsRow}
                    >
                      {journalFont.penTipOptions.map((tip) => {
                        const isSelected = journalFont.penTipId === tip.id;
                        return (
                          <Pressable
                            key={tip.id}
                            accessibilityRole="button"
                            accessibilityLabel={`Select ${tip.label} pen`}
                            accessibilityState={{ selected: isSelected }}
                            onPress={() => handleSelectPenTip(tip.id)}
                            style={[
                              styles.penTipPill,
                              {
                                backgroundColor: isSelected
                                  ? theme.colors.primary
                                  : theme.colors.surface,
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

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Toggle bold on word or selection"
                        accessibilityState={{ selected: activeBold }}
                        onPress={handleToggleBold}
                        style={[
                          styles.penTipPill,
                          {
                            backgroundColor: activeBold
                              ? theme.colors.primary
                              : theme.colors.surface,
                            borderColor: activeBold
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
                              color: activeBold
                                ? theme.colors.onPrimary
                                : theme.colors.onSurface,
                              fontFamily: theme.fonts.uiBold,
                            },
                          ]}
                        >
                          B
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Toggle italic on word or selection"
                        accessibilityState={{ selected: activeItalic }}
                        onPress={handleToggleItalic}
                        style={[
                          styles.penTipPill,
                          {
                            backgroundColor: activeItalic
                              ? theme.colors.primary
                              : theme.colors.surface,
                            borderColor: activeItalic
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
                              color: activeItalic
                                ? theme.colors.onPrimary
                                : theme.colors.onSurface,
                              fontFamily: theme.fonts.uiMedium,
                              fontStyle: 'italic',
                            },
                          ]}
                        >
                          I
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Toggle automatic bold and italic"
                        accessibilityState={{ selected: autoFormatEnabled }}
                        onPress={handleToggleAutoFormat}
                        style={[
                          styles.penTipPill,
                          {
                            backgroundColor: autoFormatEnabled
                              ? theme.colors.notebook.highlight
                              : theme.colors.surface,
                            borderColor: autoFormatEnabled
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
                              color: autoFormatEnabled
                                ? theme.colors.notebook.highlightInk
                                : theme.colors.onSurfaceMuted,
                              fontFamily: theme.fonts.uiMedium,
                            },
                          ]}
                        >
                          Auto B/I
                        </Text>
                      </Pressable>
                    </ScrollView>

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
                            onPress={() => handleSelectInkColor(colorOpt.id)}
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
                </AnimatedNotebookEntrance>
              )}

              <View style={styles.penBarHeaderRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Toggle pen selection tool"
                  onPress={() => setIsPenTrayOpen(!isPenTrayOpen)}
                  style={({ pressed }) => [
                    styles.penToolToggle,
                    {
                      backgroundColor: theme.colors.background,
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

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.listQuoteGroup}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Format bullet list"
                    onPress={() => applyListOrQuote('- ')}
                    style={[
                      styles.miniToolBtn,
                      {
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Ionicons name="list" size={16} color={theme.colors.onSurface} />
                  </Pressable>

                  {allCanvasItems.length > 0 && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={tidyUndoSnapshot ? 'Undo tidy page' : 'Tidy page'}
                      testID={tidyUndoSnapshot ? 'undo-tidy-page' : 'tidy-page'}
                      onPress={handleTidyCanvas}
                      style={[
                        styles.miniToolBtn,
                        {
                          backgroundColor: theme.colors.background,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
                        },
                      ]}
                    >
                      <Ionicons
                        name={tidyUndoSnapshot ? 'arrow-undo-outline' : 'sparkles-outline'}
                        size={16}
                        color={theme.colors.notebook.violet}
                      />
                    </Pressable>
                  )}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Format quote"
                    onPress={() => applyListOrQuote('> ')}
                    style={[
                      styles.miniToolBtn,
                      {
                        backgroundColor: theme.colors.background,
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

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Toggle notebook checklist"
                    onPress={() => setShowChecklist((v) => !v)}
                    style={[
                      styles.miniToolBtn,
                      {
                        backgroundColor: showChecklist
                          ? theme.colors.primary
                          : theme.colors.background,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Ionicons
                      name="checkbox-outline"
                      size={16}
                      color={showChecklist ? theme.colors.onPrimary : theme.colors.onSurface}
                    />
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add Polaroid photo to sheet"
                    onPress={() => void handleAddCanvasPhoto()}
                    style={[
                      styles.miniToolBtn,
                      {
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Ionicons name="image-outline" size={16} color={theme.colors.onSurface} />
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add video clip to sheet"
                    onPress={() => void handleAddCanvasVideo()}
                    style={[
                      styles.miniToolBtn,
                      {
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Ionicons name="videocam-outline" size={16} color={theme.colors.onSurface} />
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add voice memo to sheet"
                    onPress={handleAddCanvasVoice}
                    style={[
                      styles.miniToolBtn,
                      {
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Ionicons name="mic-outline" size={16} color={theme.colors.onSurface} />
                  </Pressable>

                  {isFeatureEnabled('freehandDrawing') && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Freehand draw on canvas"
                      onPress={() => {
                        setDrawingStrokes([]);
                        setRedoStrokes([]);
                        setIsDrawingOpen(true);
                      }}
                      style={[
                        styles.miniToolBtn,
                        {
                          backgroundColor: theme.colors.background,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
                        },
                      ]}
                    >
                      <Ionicons name="brush-outline" size={16} color={theme.colors.primary} />
                    </Pressable>
                  )}

                  {isFeatureEnabled('stickerCutouts') && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Create sticker cutout from photo"
                      onPress={() => void handleAddStickerCutout()}
                      style={[
                        styles.miniToolBtn,
                        {
                          backgroundColor: theme.colors.background,
                          borderColor: theme.colors.outline,
                          borderRadius: theme.radii.sm,
                        },
                      ]}
                    >
                      <Ionicons name="cut-outline" size={16} color={theme.colors.notebook.violet} />
                    </Pressable>
                  )}

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add floating note anywhere"
                    onPress={handleAddFloatingNote}
                    style={[
                      styles.miniToolBtn,
                      {
                        backgroundColor: isPlacingNote
                          ? theme.colors.primary
                          : theme.colors.background,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Ionicons
                      name="document-text-outline"
                      size={15}
                      color={isPlacingNote ? theme.colors.onPrimary : theme.colors.onSurface}
                    />
                  </Pressable>
                </ScrollView>
              </View>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
      <Modal
        visible={isAiModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          handleCancelAiResult();
          setIsAiModalOpen(false);
        }}
      >
        <View style={[styles.aiModalBackdrop, { backgroundColor: theme.colors.backdrop }]}>
          <View style={[styles.aiModalCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline, borderRadius: theme.radii.md }]}>
            <Text style={[styles.aiModalTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>Local journal helper</Text>
            <Text style={[styles.aiModalSubtitle, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>Choose the action and sources. Review every suggestion before applying it.</Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.aiActionRow}>
              {([
                ['draft', 'Draft'],
                ['summary', 'Summary'],
                ['title_tags', 'Title + tags'],
                ['tasks_dates', 'Tasks + dates'],
              ] as [JournalAiAction, string][]).map(([action, label]) => (
                <Pressable
                  key={action}
                  accessibilityRole="button"
                  accessibilityState={{ selected: aiAction === action }}
                  onPress={() => setAiAction(action)}
                  style={[styles.aiActionChip, { backgroundColor: aiAction === action ? theme.colors.primary : theme.colors.background, borderColor: theme.colors.outline }]}
                >
                  <Text style={{ color: aiAction === action ? theme.colors.onPrimary : theme.colors.onSurface, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>{label}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {([
              ['notes', 'Use typed notes', aiUseNotes, setAiUseNotes],
              ['ocr', 'Use recognized text from attached photos', aiUseOcr, setAiUseOcr],
              ['tasks', 'Use checklist items', aiUseChecklist, setAiUseChecklist],
            ] as const).map(([key, label, checked, setter]) => (
              <Pressable
                key={key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() => setter(!checked)}
                style={styles.aiSourceRow}
              >
                <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={20} color={checked ? theme.colors.primary : theme.colors.onSurfaceMuted} />
                <Text style={{ flex: 1, color: theme.colors.onSurface, fontFamily: theme.fonts.ui, fontSize: 13 }}>{label}</Text>
              </Pressable>
            ))}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isGeneratingAiResult ? 'Generating local suggestion' : 'Generate local suggestion'}
              disabled={isGeneratingAiResult || !smartFeaturesEnabled}
              onPress={() => void handleGenerateAiResult()}
              style={[styles.aiGenerateButton, { backgroundColor: theme.colors.notebook.violet, borderRadius: theme.radii.sm, opacity: isGeneratingAiResult || !smartFeaturesEnabled ? 0.65 : 1 }]}
            >
              <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiSemiBold, fontSize: 14 }}>
                {!smartFeaturesEnabled
                  ? 'Smart features off in Settings'
                  : isGeneratingAiResult
                    ? 'Thinking on this device…'
                    : 'Generate suggestion'}
              </Text>
            </Pressable>

            {isGeneratingAiResult && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel AI generation"
                onPress={handleCancelAiResult}
                style={styles.aiCancelButton}
              >
                <Text style={{ color: theme.colors.danger, fontFamily: theme.fonts.uiSemiBold, fontSize: 13 }}>
                  Cancel
                </Text>
              </Pressable>
            )}

            {aiEngineLabel && !aiResultText ? (
              <Text style={[styles.aiEngineLabel, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                {aiEngineLabel}
              </Text>
            ) : null}

            {aiResultText ? (
              <>
                <Text style={[styles.aiEngineLabel, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>{aiEngineLabel}</Text>
                <TextInput
                  accessibilityLabel="Review and edit AI suggestion"
                  value={aiResultText}
                  onChangeText={setAiResultText}
                  multiline
                  style={[styles.aiResultInput, { color: theme.colors.onSurface, backgroundColor: theme.colors.background, borderColor: theme.colors.outline, fontFamily: theme.fonts.ui }]}
                />
                <Pressable accessibilityRole="button" onPress={() => void handleApplyAiResult()} style={[styles.aiApplyButton, { backgroundColor: theme.colors.primary, borderRadius: theme.radii.sm }]}>
                  <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiSemiBold, fontSize: 14 }}>Apply reviewed suggestion</Text>
                </Pressable>
              </>
            ) : null}

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                handleCancelAiResult();
                setIsAiModalOpen(false);
              }}
              style={styles.aiCancelButton}
            >
              <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium, fontSize: 14 }}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Day Templates Modal (Phase 3.7) */}
      <Modal
        visible={isTemplatesModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsTemplatesModalOpen(false)}
      >
        <View style={[styles.aiModalBackdrop, { backgroundColor: theme.colors.backdrop }]}>
          <View
            style={[
              styles.aiModalCard,
              theme.shadows.sheet,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <Text style={[styles.aiModalTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
              Day Templates
            </Text>
            <Text style={[styles.aiModalSubtitle, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
              Tap a starter layout to append its prompts, mood, tags, and checklist to this draft.
            </Text>
            <ScrollView style={{ maxHeight: 340 }}>
              <View style={{ gap: 10 }}>
                {DAY_TEMPLATES.map((tpl) => (
                  <Pressable
                    key={tpl.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Apply ${tpl.label} template`}
                    onPress={() => void handleApplyDayTemplate(tpl)}
                    style={[
                      {
                        borderWidth: 1,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                        backgroundColor: theme.colors.background,
                        padding: 12,
                        gap: 4,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Ionicons name={tpl.icon as any} size={18} color={theme.colors.primary} />
                      <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold, fontSize: 15 }}>
                        {tpl.label}
                      </Text>
                    </View>
                    <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 12 }}>
                      {tpl.suggestedTags.map((t) => `#${t}`).join(' · ')}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              onPress={() => setIsTemplatesModalOpen(false)}
              style={styles.aiCancelButton}
            >
              <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium, fontSize: 14 }}>
                Close
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Related Memories Panel Modal (Phase 3.2) */}
      <Modal
        visible={isRelatedModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsRelatedModalOpen(false)}
      >
        <View style={[styles.aiModalBackdrop, { backgroundColor: theme.colors.backdrop }]}>
          <View
            style={[
              styles.aiModalCard,
              theme.shadows.sheet,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <Text style={[styles.aiModalTitle, { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }]}>
              Related Memories
            </Text>
            <Text style={[styles.aiModalSubtitle, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
              Matched locally via FTS5 & TF-IDF against your current writing.
            </Text>
            {loadingRelated ? (
              <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 13 }}>
                Searching your journal...
              </Text>
            ) : relatedMemories.length === 0 ? (
              <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 13 }}>
                Write a few words first to find echoing days from your archive.
              </Text>
            ) : (
              <ScrollView style={{ maxHeight: 320 }}>
                <View style={{ gap: 10 }}>
                  {relatedMemories.map((match) => (
                    <Pressable
                      key={match.memoryId}
                      accessibilityRole="button"
                      accessibilityLabel={`Open related memory from ${match.date}`}
                      onPress={() => {
                        setIsRelatedModalOpen(false);
                        router.push({ pathname: '/day/[date]' as any, params: { date: match.date } });
                      }}
                      style={{
                        borderWidth: 1,
                        borderColor: theme.colors.outline,
                        borderRadius: theme.radii.sm,
                        backgroundColor: theme.colors.background,
                        padding: 12,
                        gap: 4,
                      }}
                    >
                      <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>
                        {match.date}{match.title ? ` · ${match.title}` : ''}
                      </Text>
                      <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.ui, fontSize: 13 }}>
                        {match.snippet}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => setIsRelatedModalOpen(false)}
              style={styles.aiCancelButton}
            >
              <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium, fontSize: 14 }}>
                Close
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* In-place Scribble floating bar when active */}
      {isDrawingOpen && (
        <View
          style={{
            position: 'absolute',
            top: 108,
            left: 14,
            right: 14,
            zIndex: 60,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            padding: 10,
            borderWidth: 1,
            borderColor: theme.colors.outline,
            borderRadius: theme.radii.md,
            backgroundColor: theme.colors.surface,
            ...theme.shadows.paper,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Select Pen tool"
            onPress={() => setDrawingTool('pen')}
            style={[
              styles.penTipPill,
              {
                backgroundColor:
                  drawingTool === 'pen' ? theme.colors.primary : theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Text
              style={{
                color: drawingTool === 'pen' ? theme.colors.onPrimary : theme.colors.onSurface,
                fontFamily: theme.fonts.uiSemiBold,
                fontSize: 12,
              }}
            >
              Pen · {journalFont.penTip.label}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Select Eraser tool"
            onPress={() => setDrawingTool('eraser')}
            style={[
              styles.penTipPill,
              {
                backgroundColor:
                  drawingTool === 'eraser' ? theme.colors.primary : theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Text
              style={{
                color: drawingTool === 'eraser' ? theme.colors.onPrimary : theme.colors.onSurface,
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
            onPress={() => {
              if (drawingStrokes.length === 0) return;
              const last = drawingStrokes[drawingStrokes.length - 1];
              setDrawingStrokes((prev) => prev.slice(0, -1));
              setRedoStrokes((prev) => [...prev, last]);
            }}
            style={[
              styles.penTipPill,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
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
            onPress={() => {
              if (redoStrokes.length === 0) return;
              const next = redoStrokes[redoStrokes.length - 1];
              setRedoStrokes((prev) => prev.slice(0, -1));
              setDrawingStrokes((prev) => [...prev, next]);
            }}
            style={[
              styles.penTipPill,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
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
            onPress={() => void handleSaveDrawingToCanvas()}
            style={[
              styles.penTipPill,
              {
                backgroundColor: theme.colors.primary,
                borderColor: theme.colors.inkOutline,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Text style={{ color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold, fontSize: 12 }}>
              Done
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel scribble"
            onPress={() => {
              setDrawingStrokes([]);
              setIsDrawingOpen(false);
            }}
            style={[
              styles.penTipPill,
              {
                backgroundColor: theme.colors.background,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.full,
              },
            ]}
          >
            <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium, fontSize: 12 }}>
              Cancel
            </Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  tagsInput: {
    height: NOTEBOOK_LINE_HEIGHT,
    paddingHorizontal: 4,
    paddingVertical: 0,
    marginBottom: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    fontSize: 13,
    lineHeight: NOTEBOOK_LINE_HEIGHT,
    includeFontPadding: false,
  },
  notePlacementHint: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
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
    marginHorizontal: 8,
    minWidth: 0,
  },
  dateTitle: {
    fontSize: 16,
    lineHeight: 20,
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
  writeActionRibbon: {
    flexGrow: 0,
    borderBottomWidth: 1,
  },
  writeActionRibbonContent: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
    alignItems: 'center',
  },
  ribbonPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: 999,
  },
  ribbonPillText: {
    fontSize: 13,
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
  sheetScaledBox: {
    overflow: 'hidden',
  },
  promptBannerOuter: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
  },
  notebookPage: {
    flex: 1,
    width: SHEET_BASE_WIDTH,
    height: SHEET_BASE_HEIGHT,
  },
  pageContent: {
    paddingLeft: 46, // Past vertical pink margin line
    paddingRight: 28,
    paddingTop: NOTEBOOK_LINE_HEIGHT, // Exact multiple keeps every baseline on 28dp line
    paddingBottom: 240,
    width: SHEET_BASE_WIDTH,
    height: SHEET_BASE_HEIGHT,
    position: 'relative',
  },
  writingColumn: {
    width: 340,
    maxWidth: 360,
  },
  promptBannerWrapper: {
    marginBottom: 4,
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
  bottomControlsDock: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 8,
  },
  penBarContainer: {
    paddingTop: 2,
    gap: 8,
  },
  penBarHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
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
    minHeight: NOTEBOOK_LINE_HEIGHT * 12, // Expansive vertical writing space directly on 28dp lines
    paddingTop: 2,
    paddingBottom: 0,
    marginTop: 0,
    includeFontPadding: false,
  },
  aiModalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  aiModalCard: {
    maxHeight: '90%',
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  aiModalTitle: {
    fontSize: 20,
    lineHeight: 26,
  },
  aiModalSubtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  aiActionRow: {
    gap: 8,
    paddingVertical: 2,
  },
  aiActionChip: {
    minHeight: 38,
    paddingHorizontal: 11,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 16,
  },
  aiSourceRow: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  aiGenerateButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  aiEngineLabel: {
    fontSize: 11,
  },
  aiResultInput: {
    minHeight: 100,
    maxHeight: 220,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    lineHeight: 20,
    textAlignVertical: 'top',
  },
  aiApplyButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  aiCancelButton: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
