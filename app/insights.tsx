import React, { useState, useCallback, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  TextInput,
  Alert,
  Modal,
  Share,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import { useTheme, useJournalFont } from '@/src/theme';
import {
  NotebookBackground,
  PaperSurface,
  PaperNote,
  PaperDivider,
  PrimaryButton,
  SecondaryButton,
  PaywallGate,
} from '@/src/components';
import { AnimatedNotebookEntrance, AnimatedPencilLoader } from '@/src/animation';
import {
  summarizerEngine,
  PeriodSummaryResult,
  DiaryAnswerResult,
  StatsPeriod,
} from '@/src/features/insights';
import { ocrService, BatchScanSummary } from '@/src/features/ocr/ocrService';
import {
  taskRepository,
  HabitStatSummary,
} from '@/src/features/tasks/taskRepository';
import { organizationRepository } from '@/src/features/organization/organizationRepository';
import {
  localMemoryRepository,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { capsulesRepository } from '@/src/features/retention/capsulesRepository';
import { analyzePatterns, PatternsReport } from '@/src/features/retention/patternsAnalyzer';
import { buildUserApiSnapshot } from '@/src/features/userApi/userApiFormatter';
import { getDeviceAiCapabilities } from '@/src/platform/deviceCapabilities';
import { localAiManager, DownloadedSlmInfo } from '@/src/platform/localAi';
import { useAiSettingsStore } from '@/src/features/aiActions/aiSettingsStore';
import { isFeatureEnabled } from '@/src/config/features';
import { haptics } from '@/src/platform/haptics';

const PERIOD_OPTIONS: { id: StatsPeriod; label: string }[] = [
  { id: 'week', label: '7 Days' },
  { id: 'month', label: 'This Month' },
  { id: 'year', label: 'This Year' },
];

export default function InsightsScreen() {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const router = useRouter();

  const [period, setPeriod] = useState<StatsPeriod>('month');
  const [summaryResult, setSummaryResult] = useState<PeriodSummaryResult | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);

  const [question, setQuestion] = useState('');
  const [answerResult, setAnswerResult] = useState<DiaryAnswerResult | null>(null);
  const [isAnswering, setIsAnswering] = useState(false);

  const [isScanningOcr, setIsScanningOcr] = useState(false);
  const [ocrProgressText, setOcrProgressText] = useState<string | null>(null);

  const [downloadedModels, setDownloadedModels] = useState<DownloadedSlmInfo[]>([]);
  const { smartFeaturesEnabled, selectedModelId } = useAiSettingsStore();
  const qaAbortRef = useRef<AbortController | null>(null);
  const [qaStatusNote, setQaStatusNote] = useState<string | null>(null);

  const [habitStats, setHabitStats] = useState<HabitStatSummary[]>([]);
  const [patternsReport, setPatternsReport] = useState<PatternsReport | null>(null);
  const [userApiJson, setUserApiJson] = useState<string | null>(null);
  const [showUserApiModal, setShowUserApiModal] = useState(false);

  const caps = getDeviceAiCapabilities();

  const loadSummary = useCallback(
    async (targetPeriod: StatsPeriod, forceRefresh = false) => {
      setIsLoadingSummary(true);
      try {
        const res = await summarizerEngine.generatePeriodSummary(targetPeriod, {
          forceRefresh,
          preferredModelId: selectedModelId,
        });
        setSummaryResult(res);
      } catch {
        // Ignore transient errors
      } finally {
        setIsLoadingSummary(false);
      }
    },
    [selectedModelId],
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      async function bootstrap() {
        try {
          const list = await localAiManager.getDownloadedModels();
          if (active) {
            setDownloadedModels(list);
          }
        } catch {
          // Graceful fallback
        }
        try {
          const [res, habits] = await Promise.all([
            summarizerEngine.generatePeriodSummary(period, {
              forceRefresh: false,
              preferredModelId: selectedModelId,
            }),
            taskRepository.getHabitStats(),
          ]);
          if (active) {
            setSummaryResult(res);
            setHabitStats(habits);
          }
          if (typeof localMemoryRepository.getAllMemories === 'function') {
            try {
              const [allMems, allItems, allTasks, allTags, sealedIds] = await Promise.all([
                localMemoryRepository.getAllMemories(),
                localMemoryRepository.getAllItems(),
                taskRepository.getAllTasks(),
                organizationRepository.getAllTaggedMemories(),
                capsulesRepository.getSealedMemoryIds(),
              ]);
              const itemMap = new Map<string, LocalMemoryItem[]>();
              for (const it of allItems) {
                const list = itemMap.get(it.memory_id);
                if (list) list.push(it);
                else itemMap.set(it.memory_id, [it]);
              }
              const report = analyzePatterns({
                memories: allMems,
                itemsByMemoryId: itemMap,
                tasks: allTasks,
                taggedMemories: allTags,
                sealedMemoryIds: sealedIds,
              });
              if (active) setPatternsReport(report);
            } catch {
              // Ignore in minimal test mocks
            }
          }
        } catch {
          // Graceful fallback
        } finally {
          if (active) setIsLoadingSummary(false);
        }
      }
      void bootstrap();
      return () => {
        active = false;
        qaAbortRef.current?.abort();
      };
    }, [period, selectedModelId]),
  );

  const handleAskDiary = async () => {
    if (!question.trim() || isAnswering) return;
    haptics.selection();
    qaAbortRef.current?.abort();
    const controller = new AbortController();
    qaAbortRef.current = controller;
    setIsAnswering(true);
    setQaStatusNote('Working on this device...');
    try {
      const res = await summarizerEngine.answerDiaryQuestion(question, {
        preferredModelId: selectedModelId,
        signal: controller.signal,
        onProgress: (stage) => {
          if (!controller.signal.aborted) {
            setQaStatusNote(
              stage === 'loading'
                ? 'Loading local model...'
                : stage === 'generating'
                  ? 'Drafting grounded answer...'
                  : 'Unloading model...',
            );
          }
        },
      });
      setAnswerResult(res);
      setQaStatusNote(res.statusMessage);
    } catch {
      setQaStatusNote('Failed to run local Q&A. Your entries remain untouched.');
      Alert.alert(
        'Local AI unavailable',
        'Your entries are still saved. Try again after the local journal index is ready.',
      );
    } finally {
      if (qaAbortRef.current === controller) {
        qaAbortRef.current = null;
      }
      setIsAnswering(false);
    }
  };

  const handleCancelAskDiary = () => {
    qaAbortRef.current?.abort();
    void localAiManager.cancelActiveInference();
    setIsAnswering(false);
    setQaStatusNote('Cancelled.');
  };

  const handleBatchScanOcr = async () => {
    if (isScanningOcr) return;
    haptics.selection();
    setIsScanningOcr(true);
    setOcrProgressText('Checking unindexed photos...');
    try {
      const res: BatchScanSummary = await ocrService.scanAllUnindexedPhotos(
        (completed, total) => {
          setOcrProgressText(`Scanning photo ${completed} of ${total}...`);
        },
      );
      if (res.totalQueued === 0) {
        setOcrProgressText('All photos are already indexed for search.');
      } else if (res.unavailable > 0 && res.succeeded === 0) {
        setOcrProgressText(
          'Native OCR requires an EAS/Android/iOS Dev Build with ML Kit linked.',
        );
      } else {
        setOcrProgressText(
          `Indexed ${res.succeeded} photo${res.succeeded === 1 ? '' : 's'} into offline search.`,
        );
        await loadSummary(period, true);
      }
    } catch {
      setOcrProgressText('Photo indexing could not finish. Your original photos are unchanged.');
    } finally {
      setIsScanningOcr(false);
    }
  };

  const handlePreviewUserApi = async () => {
    haptics.selection();
    const snapshot = await buildUserApiSnapshot();
    setUserApiJson(JSON.stringify(snapshot, null, 2));
    setShowUserApiModal(true);
  };

  const handleShareUserApi = async () => {
    if (!userApiJson) return;
    try {
      await Share.share({
        message: userApiJson,
        title: 'Tap-a-Day User API Snapshot',
      });
    } catch {
      // Ignore user cancel
    }
  };

  const stats = summaryResult?.stats;

  return (
    <NotebookBackground variant="subtlePaper">
      <SafeAreaView style={styles.safeArea}>
        {/* Top Bar */}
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
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.headerIconBtn,
              { opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.onSurface} />
          </Pressable>

          <Text
            style={[
              styles.headerTitle,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Insights & AI
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh summary"
            onPress={() => {
              haptics.selection();
              void loadSummary(period, true);
            }}
            style={({ pressed }) => [
              styles.headerIconBtn,
              { opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <Ionicons name="refresh" size={20} color={theme.colors.primary} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Period Switcher */}
          <View style={styles.periodRow}>
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`View ${opt.label} insights`}
                  onPress={() => {
                    haptics.selection();
                    setIsLoadingSummary(true);
                    setPeriod(opt.id);
                  }}
                  style={[
                    styles.periodPill,
                    {
                      backgroundColor: active
                        ? theme.colors.primary
                        : theme.colors.surface,
                      borderColor: active
                        ? theme.colors.inkOutline
                        : theme.colors.outline,
                      borderRadius: theme.radii.full,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[
                      styles.periodText,
                      {
                        color: active ? theme.colors.onPrimary : theme.colors.onSurface,
                        fontFamily: active ? theme.fonts.uiBold : theme.fonts.uiMedium,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {isLoadingSummary && !summaryResult ? (
            <View style={styles.loadingBox}>
              <AnimatedPencilLoader
                color={theme.colors.primary}
                label="Summarizing your notebook..."
              />
            </View>
          ) : (
            <>
              {/* Deterministic SQLite Stats Grid */}
              {stats && (
                <AnimatedNotebookEntrance translateY={8}>
                  <View style={styles.statsGrid}>
                    <PaperSurface style={styles.statBox}>
                      <Text
                        style={[
                          styles.statValue,
                          { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        {stats.totalMemories}
                      </Text>
                      <Text
                        style={[
                          styles.statLabel,
                          { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                        ]}
                      >
                        Entries
                      </Text>
                    </PaperSurface>

                    <PaperSurface style={styles.statBox}>
                      <Text
                        style={[
                          styles.statValue,
                          { color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        {stats.totalWords.toLocaleString()}
                      </Text>
                      <Text
                        style={[
                          styles.statLabel,
                          { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                        ]}
                      >
                        Words
                      </Text>
                    </PaperSurface>

                    <PaperSurface style={styles.statBox}>
                      <Text
                        style={[
                          styles.statValue,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        {stats.streak.current}d
                      </Text>
                      <Text
                        style={[
                          styles.statLabel,
                          { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                        ]}
                      >
                        Streak ({stats.streak.longest}d best)
                      </Text>
                    </PaperSurface>

                    <PaperSurface style={styles.statBox}>
                      <Text
                        style={[
                          styles.statValue,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        {stats.mediaCounts.photos}
                      </Text>
                      <Text
                        style={[
                          styles.statLabel,
                          { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                        ]}
                      >
                        Photos ({stats.mediaCounts.ocrIndexedPhotos} OCR)
                      </Text>
                    </PaperSurface>
                  </View>
                </AnimatedNotebookEntrance>
              )}

              {/* Personal Summary Paper Note */}
              {summaryResult && (
                <AnimatedNotebookEntrance index={1} triggerKey={summaryResult.periodKey}>
                  <PaperNote withTape accentEdge="violet" style={styles.summaryCard}>
                    <View style={styles.summaryHeaderRow}>
                      <Text
                        style={[
                          styles.cardEyebrow,
                          { color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        {summaryResult.periodLabel} Recap
                      </Text>
                      <View
                        style={[
                          styles.engineBadge,
                          {
                            backgroundColor: theme.colors.background,
                            borderColor: theme.colors.outline,
                            borderRadius: theme.radii.full,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.engineBadgeText,
                            { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                          ]}
                        >
                          {summaryResult.engine === 'local_slm'
                            ? `Local AI · ${summaryResult.modelId}`
                            : summaryResult.cached
                              ? 'Instant Cache'
                              : 'On-Device Summary'}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={[
                        styles.summaryBody,
                        {
                          color: journalFont.inkColor,
                          fontFamily: journalFont.fontFamily,
                        },
                      ]}
                    >
                      {summaryResult.summaryText}
                    </Text>

                    {summaryResult.topKeywords.length > 0 && (
                      <View style={styles.keywordsRow}>
                        {summaryResult.topKeywords.map((kw) => (
                          <View
                            key={kw}
                            style={[
                              styles.keywordChip,
                              {
                                backgroundColor: theme.colors.background,
                                borderColor: theme.colors.outline,
                                borderRadius: theme.radii.full,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.keywordText,
                                { color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold },
                              ]}
                            >
                              #{kw}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </PaperNote>
                </AnimatedNotebookEntrance>
              )}

              {/* Mood Distribution & Places */}
              {stats && (stats.moodBreakdown.length > 0 || stats.topPlaces.length > 0) && (
                <PaperSurface style={styles.sectionCard}>
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    Patterns & Places
                  </Text>

                  {stats.mostActiveWeekday && (
                    <Text
                      style={[
                        styles.sectionSubline,
                        { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      Most active writing day: {stats.mostActiveWeekday} · Avg{' '}
                      {stats.avgWordsPerEntry} words/entry
                    </Text>
                  )}

                  {stats.moodBreakdown.slice(0, 4).map((m) => (
                    <View key={m.mood} style={styles.moodRow}>
                      <Text
                        style={[
                          styles.moodLabel,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                        ]}
                      >
                        {m.label}
                      </Text>
                      <View
                        style={[
                          styles.moodBarTrack,
                          {
                            backgroundColor: theme.colors.surfaceVariant,
                            borderRadius: theme.radii.full,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.moodBarFill,
                            {
                              width: `${Math.max(8, m.percentage)}%`,
                              backgroundColor: theme.moods[m.mood].fill,
                              borderRadius: theme.radii.full,
                            },
                          ]}
                        />
                      </View>
                      <Text
                        style={[
                          styles.moodPct,
                          { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        {m.count} ({m.percentage}%)
                      </Text>
                    </View>
                  ))}

                  {stats.topPlaces.length > 0 && (
                    <>
                      <PaperDivider />
                      <Text
                        style={[
                          styles.subHeading,
                          { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        Top Places
                      </Text>
                      <View style={styles.placesRow}>
                        {stats.topPlaces.map((p) => (
                          <View
                            key={p.name}
                            style={[
                              styles.placeChip,
                              {
                                backgroundColor: theme.colors.background,
                                borderColor: theme.colors.outline,
                                borderRadius: theme.radii.sm,
                              },
                            ]}
                          >
                            <Ionicons
                              name="location-outline"
                              size={13}
                              color={theme.colors.primary}
                            />
                            <Text
                              style={[
                                styles.placeChipText,
                                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                              ]}
                            >
                              {p.name} ({p.count})
                            </Text>
                          </View>
                        ))}
                      </View>
                    </>
                  )}
                </PaperSurface>
              )}

              {/* Patterns Correlation Card (Phase 3.5) */}
              <PaywallGate feature="patterns">
                <PaperSurface style={styles.sectionCard}>
                  <View style={styles.summaryHeaderRow}>
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      Patterns (Observed Co-Occurrences)
                    </Text>
                  </View>
                  {patternsReport && !patternsReport.sufficient ? (
                    <Text style={[styles.sectionSubline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                      Needs at least {patternsReport.requiredSampleSize} mood-logged days before surfacing patterns ({patternsReport.sampleSize} logged so far). {patternsReport.disclaimer}
                    </Text>
                  ) : patternsReport && patternsReport.patterns.length > 0 ? (
                    <View style={{ gap: 10 }}>
                      <Text style={[styles.sectionSubline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                        Sample size: {patternsReport.sampleSize} logged days. {patternsReport.disclaimer}
                      </Text>
                      {patternsReport.patterns.map((pat) => (
                        <View
                          key={pat.id}
                          style={{
                            borderWidth: 1,
                            borderColor: theme.colors.outline,
                            borderRadius: theme.radii.sm,
                            backgroundColor: theme.colors.background,
                            padding: 12,
                            gap: 4,
                          }}
                        >
                          <Text style={{ color: theme.colors.primary, fontFamily: theme.fonts.uiBold, fontSize: 13 }}>
                            {pat.title} · n={pat.sampleSize}
                          </Text>
                          <Text style={{ color: theme.colors.onSurface, fontFamily: theme.fonts.ui, fontSize: 13, lineHeight: 19 }}>
                            {pat.description}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={[styles.sectionSubline, { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }]}>
                      Keep logging moods and habits to inspect cautious statistical correlations (minimum 14 days).
                    </Text>
                  )}
                </PaperSurface>
              </PaywallGate>

              {/* Habits & Tasks Tracker + Future User API */}
              <PaperSurface style={styles.sectionCard}>
                <View style={styles.summaryHeaderRow}>
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    Habits & Checklists
                  </Text>
                  <View
                    style={[
                      styles.engineBadge,
                      {
                        backgroundColor: theme.colors.surfaceVariant,
                        borderRadius: theme.radii.full,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.engineBadgeText,
                        { color: theme.colors.primary, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      User API Ready
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.sectionSubline,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Tracks notebook checkboxes and daily habit streaks for your future external User API.
                </Text>

                {habitStats.length > 0 ? (
                  <View style={styles.habitList}>
                    {habitStats.map((h) => (
                      <View
                        key={h.habitKey}
                        style={[
                          styles.habitRow,
                          {
                            backgroundColor: theme.colors.background,
                            borderColor: theme.colors.outline,
                            borderRadius: theme.radii.sm,
                          },
                        ]}
                      >
                        <View style={styles.habitInfo}>
                          <Text
                            style={[
                              styles.habitTitle,
                              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                            ]}
                          >
                            {h.label}
                          </Text>
                          <Text
                            style={[
                              styles.habitMeta,
                              { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                            ]}
                          >
                            {h.completedCount}/{h.totalTasks} done · {h.completionRate}% · target {h.targetPerWeek}/wk
                          </Text>
                          <View style={styles.habitHistory}>
                            {h.recentActivity.map((day) => (
                              <View
                                key={day.date}
                                accessibilityLabel={
                                  day.taskCount === 0
                                    ? `${format(parseISO(day.date), 'EEE')}: no checklist planned`
                                    : `${format(parseISO(day.date), 'EEE')}: ${day.completedCount} of ${day.taskCount} complete`
                                }
                                style={[
                                  styles.habitDayMark,
                                  {
                                    backgroundColor:
                                      day.taskCount > 0 && day.completedCount === day.taskCount
                                        ? theme.colors.notebook.softGreen
                                        : theme.colors.surfaceVariant,
                                    borderColor: theme.colors.outline,
                                  },
                                ]}
                              >
                                <Text style={{ color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui, fontSize: 9 }}>
                                  {format(parseISO(day.date), 'EEEEE')}
                                </Text>
                              </View>
                            ))}
                          </View>
                        </View>
                        <View
                          style={[
                            styles.habitStreakBadge,
                            {
                              backgroundColor: theme.colors.surfaceVariant,
                              borderRadius: theme.radii.full,
                            },
                          ]}
                        >
                          <Ionicons name="flame-outline" size={13} color={theme.colors.primary} />
                          <Text
                            style={[
                              styles.habitStreakText,
                              { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
                            ]}
                          >
                            {h.currentStreak}d
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text
                    style={[
                      styles.sectionSubline,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    No habit checkboxes logged yet. Tap + Task inside Write Entry to track habits on your notebook page.
                  </Text>
                )}

                <SecondaryButton
                  title="Preview User API JSON Snapshot"
                  onPress={() => void handlePreviewUserApi()}
                />
              </PaperSurface>

              {/* Ask My Diary (Grounded Local RAG) */}
              <PaperSurface style={styles.sectionCard}>
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Ask My Diary
                </Text>
                <Text
                  style={[
                    styles.sectionSubline,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Searches your journal notes, places, moods, and OCR-scanned photo text locally.
                </Text>

                <TextInput
                  accessibilityLabel="Ask a question about your diary"
                  value={question}
                  onChangeText={setQuestion}
                  placeholder="e.g. What receipts or cafes did I visit? How is my streak?"
                  placeholderTextColor={theme.colors.onSurfaceMuted}
                  style={[
                    styles.questionInput,
                    {
                      backgroundColor: theme.colors.background,
                      borderColor: theme.colors.outline,
                      color: theme.colors.onSurface,
                      borderRadius: theme.radii.sm,
                      fontFamily: theme.fonts.ui,
                    },
                  ]}
                  returnKeyType="search"
                  onSubmitEditing={() => void handleAskDiary()}
                />

                <PrimaryButton
                  title={isAnswering ? 'Searching...' : 'Ask Offline Assistant'}
                  onPress={() => void handleAskDiary()}
                  disabled={!question.trim() || isAnswering || !smartFeaturesEnabled}
                  loading={isAnswering}
                />

                {isAnswering && (
                  <SecondaryButton
                    title="Cancel"
                    onPress={handleCancelAskDiary}
                  />
                )}

                {qaStatusNote && (
                  <Text
                    style={[
                      styles.ocrStatusNote,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                    ]}
                  >
                    {qaStatusNote}
                  </Text>
                )}

                {!smartFeaturesEnabled && (
                  <Text
                    style={[
                      styles.ocrStatusNote,
                      { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    Smart features are turned off. Enable them in Settings &gt; Advanced.
                  </Text>
                )}

                {answerResult && (
                  <View
                    style={[
                      styles.answerBox,
                      {
                        backgroundColor: theme.colors.background,
                        borderColor: theme.colors.notebook.notebookBlue,
                        borderRadius: theme.radii.sm,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.answerText,
                        { color: journalFont.inkColor, fontFamily: journalFont.fontFamily },
                      ]}
                    >
                      {answerResult.answer}
                    </Text>

                    {answerResult.sources.length > 0 && (
                      <View style={styles.sourcesList}>
                        {answerResult.sources.map((src) => (
                          <Pressable
                            key={`${src.memoryId}-${src.matchType}`}
                            accessibilityRole="button"
                            accessibilityLabel={`Open memory on ${src.date}`}
                            onPress={() =>
                              router.push({
                                pathname: '/day/[date]' as any,
                                params: { date: src.date },
                              })
                            }
                            style={[
                              styles.sourceChip,
                              {
                                backgroundColor: theme.colors.surface,
                                borderColor: theme.colors.outline,
                                borderRadius: theme.radii.sm,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.sourceDate,
                                { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
                              ]}
                            >
                              {format(parseISO(src.date), 'MMM d, yyyy')} · {src.matchType.toUpperCase()}
                            </Text>
                            <Text
                              numberOfLines={2}
                              style={[
                                styles.sourceExcerpt,
                                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                              ]}
                            >
                              {src.excerpt}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </View>
                )}
              </PaperSurface>

              {/* On-Device Photo OCR & Optional SLM Manager */}
              <PaperSurface style={styles.sectionCard}>
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  On-Device OCR & AI Hardware
                </Text>
                <Text
                  style={[
                    styles.sectionSubline,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Device tier: {caps.tier.replace('_', ' ')}
                  {caps.ramMb ? ` (${caps.ramMb} MB RAM)` : ''} · Context budget{' '}
                  {caps.maxContextChars} chars
                </Text>

                <SecondaryButton
                  title={isScanningOcr ? 'Scanning Photos...' : 'Scan Unindexed Photos (OCR)'}
                  onPress={() => void handleBatchScanOcr()}
                  disabled={isScanningOcr}
                />

                {ocrProgressText && (
                  <Text
                    style={[
                      styles.ocrStatusNote,
                      { color: theme.colors.primary, fontFamily: theme.fonts.uiMedium },
                    ]}
                  >
                    {ocrProgressText}
                  </Text>
                )}

                <PaperDivider />
                <Text
                  style={[
                    styles.subHeading,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  {isFeatureEnabled('localSlm') ? 'On-Device AI Models' : 'On-Device Smart Features'}
                </Text>
                <Text
                  style={[
                    styles.sectionSubline,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  {!smartFeaturesEnabled
                    ? 'Smart features are currently paused in Settings.'
                    : isFeatureEnabled('localSlm') && downloadedModels.length > 0 && localAiManager.hasInferenceBridge()
                      ? `${downloadedModels.length} verified local model${downloadedModels.length === 1 ? '' : 's'} ready.`
                      : isFeatureEnabled('localSlm')
                        ? 'Running fast zero-RAM offline fallback. Manage Smart features and optional models in Settings > Advanced.'
                        : 'Running fast, zero-RAM deterministic summaries, FTS5 search, and Ask My Diary locally on your device.'}
                </Text>

                <SecondaryButton
                  title={
                    isFeatureEnabled('localSlm')
                      ? 'Manage Models in Settings > Advanced'
                      : 'Configure AI in Settings > Advanced'
                  }
                  onPress={() => router.push('/settings-advanced' as any)}
                />
              </PaperSurface>
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <Modal
        visible={showUserApiModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowUserApiModal(false)}
      >
        <View
          style={[
            styles.modalBackdrop,
            { backgroundColor: theme.colors.backdrop },
          ]}
        >
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.md,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                ]}
              >
                User API Snapshot (v1.0)
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close User API preview"
                onPress={() => setShowUserApiModal(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color={theme.colors.onSurface} />
              </Pressable>
            </View>
            <Text
              style={[
                styles.sectionSubline,
                { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Read-only JSON contract ready for future companion integrations:
            </Text>
            <ScrollView
              style={[
                styles.apiJsonScroll,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Text
                selectable
                style={[
                  styles.apiJsonText,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.ui },
                ]}
              >
                {userApiJson || '{}'}
              </Text>
            </ScrollView>
            <View style={styles.modalActions}>
              <SecondaryButton
                title="Share JSON"
                onPress={() => void handleShareUserApi()}
              />
              <PrimaryButton
                title="Done"
                onPress={() => setShowUserApiModal(false)}
              />
            </View>
          </View>
        </View>
      </Modal>
    </NotebookBackground>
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
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  headerIconBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 22,
    lineHeight: 28,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 48,
    gap: 14,
  },
  periodRow: {
    flexDirection: 'row',
    gap: 8,
  },
  periodPill: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  periodText: {
    fontSize: 12,
  },
  loadingBox: {
    paddingVertical: 56,
    alignItems: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statBox: {
    flexBasis: '48%',
    flexGrow: 1,
    padding: 14,
    gap: 2,
  },
  statValue: {
    fontSize: 22,
  },
  statLabel: {
    fontSize: 12,
  },
  summaryCard: {
    marginTop: 6,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 6,
  },
  cardEyebrow: {
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  engineBadge: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  engineBadgeText: {
    fontSize: 11,
  },
  summaryBody: {
    fontSize: 17,
    lineHeight: 26,
  },
  keywordsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 12,
  },
  keywordChip: {
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  keywordText: {
    fontSize: 12,
  },
  sectionCard: {
    padding: 16,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 18,
  },
  sectionSubline: {
    fontSize: 13,
    lineHeight: 19,
  },
  subHeading: {
    fontSize: 14,
    marginTop: 2,
  },
  moodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  moodLabel: {
    width: 70,
    fontSize: 13,
  },
  moodBarTrack: {
    flex: 1,
    height: 10,
    overflow: 'hidden',
  },
  moodBarFill: {
    height: '100%',
  },
  moodPct: {
    width: 68,
    textAlign: 'right',
    fontSize: 12,
  },
  placesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  placeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  placeChipText: {
    fontSize: 12,
  },
  questionInput: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    minHeight: 48,
  },
  answerBox: {
    marginTop: 6,
    padding: 14,
    borderWidth: 1,
    gap: 10,
  },
  answerText: {
    fontSize: 16,
    lineHeight: 24,
  },
  sourcesList: {
    gap: 8,
  },
  sourceChip: {
    borderWidth: 1,
    padding: 10,
    gap: 3,
  },
  sourceDate: {
    fontSize: 12,
  },
  sourceExcerpt: {
    fontSize: 13,
    lineHeight: 18,
  },
  ocrStatusNote: {
    fontSize: 13,
    marginTop: 2,
  },
  modelRow: {
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modelInfo: {
    flex: 1,
    gap: 2,
  },
  modelName: {
    fontSize: 14,
  },
  modelDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  ramWarning: {
    fontSize: 11,
    marginTop: 2,
  },
  ramRequirement: {
    fontSize: 11,
    marginTop: 2,
  },
  habitList: {
    gap: 8,
  },
  habitRow: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  habitInfo: {
    flex: 1,
    gap: 2,
  },
  habitTitle: {
    fontSize: 14,
  },
  habitMeta: {
    fontSize: 12,
  },
  habitHistory: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 4,
  },
  habitDayMark: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitStreakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  habitStreakText: {
    fontSize: 12,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderWidth: 1,
    padding: 16,
    maxHeight: '82%',
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalCloseBtn: {
    padding: 6,
  },
  apiJsonScroll: {
    borderWidth: 1,
    padding: 10,
    maxHeight: 280,
  },
  apiJsonText: {
    fontSize: 11,
    lineHeight: 16,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  modelActions: {
    alignItems: 'flex-end',
  },
  smallPillBtn: {
    minHeight: 40,
    minWidth: 74,
    borderWidth: 1,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
