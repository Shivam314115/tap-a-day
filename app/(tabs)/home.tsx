import React, { useState, useCallback, useEffect } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import { useTheme, useJournalFont, MoodType } from '@/src/theme';
import {
  AnimatedNotebookEntrance,
  isTestEnvironment,
  usePressAnimation,
  useReducedMotion,
} from '@/src/animation';
import {
  StreakPill,
  MemoryCard,
  EmptyState,
  AddSheet,
  AddOptionType,
  NotebookBackground,
  PaperNote,
  PaperSurface,
  PaperDivider,
  SectionHeader,
  MoodChip,
} from '@/src/components';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import {
  calculateStreak,
  countDaysRememberedInYear,
  StreakInfo,
} from '@/src/features/memories/streak';
import { voiceAsr } from '@/src/platform/voiceAsr';
import { voiceTranscriptionQueue } from '@/src/features/voice/transcriptionQueue';
import { isFeatureEnabled } from '@/src/config/features';
import { capsulesRepository } from '@/src/features/retention/capsulesRepository';
import {
  EchoMemoryMatch,
  findOnThisDayMemories,
  updateEchoesAndroidWidget,
} from '@/src/features/retention/echoesAndLetters';
import {
  consumePendingNativeShareIntent,
  inboxRepository,
} from '@/src/features/capture';
import { getDailyPrompt, DailyPrompt } from '@/src/config/prompts';
import { useAuthStore } from '@/src/features/auth';
import { profileRepository } from '@/src/features/profile';
import { crypto } from '@/src/platform/crypto';
import { haptics } from '@/src/platform/haptics';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { syncWorker } from '@/src/features/sync/syncWorker';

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

function getGreeting(date: Date = new Date(), name?: string | null): string {
  const hours = date.getHours();
  let greeting = 'Good morning';
  if (hours >= 12 && hours < 17) {
    greeting = 'Good afternoon';
  } else if (hours >= 17 || hours < 5) {
    greeting = 'Good evening';
  }

  if (name && name.trim()) {
    return `${greeting}, ${name.trim()}`;
  }
  return greeting;
}

export default function HomeScreen() {
  const theme = useTheme();
  const journalFont = useJournalFont();
  const reducedMotion = useReducedMotion();
  const router = useRouter();
  const { user } = useAuthStore();

  const [displayName, setDisplayName] = useState<string | null>(null);
  const [dailyPrompt, setDailyPrompt] = useState<DailyPrompt>(() =>
    getDailyPrompt([], new Date()),
  );
  const [streak, setStreak] = useState<StreakInfo>({
    current: 0,
    longest: 0,
    hasToday: false,
    isWelcomeBack: true,
  });
  const [daysRememberedThisYear, setDaysRememberedThisYear] = useState(0);
  const [recentMemories, setRecentMemories] = useState<LocalMemory[]>([]);
  const [todayMemory, setTodayMemory] = useState<LocalMemory | null>(null);
  const [selectedMood, setSelectedMood] = useState<MoodType | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAddSheetVisible, setIsAddSheetVisible] = useState(false);
  const [echoes, setEchoes] = useState<EchoMemoryMatch[]>([]);

  const fabPress = usePressAnimation({
    scaleTo: 0.94,
    translateY: 1.5,
    haptic: 'selection',
  });
  const [fabRotate] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const target = isAddSheetVisible ? 1 : 0;
    if (reducedMotion || isTestEnvironment()) {
      fabRotate.setValue(target);
      return;
    }
    const anim = Animated.spring(fabRotate, {
      toValue: target,
      ...theme.motion.spring.stickerPop,
    });
    anim.start();
    return () => anim.stop();
  }, [fabRotate, isAddSheetVisible, reducedMotion, theme.motion.spring.stickerPop]);

  const fabIconRotation = fabRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '45deg'],
  });

  // Load user profile (name + interests)
  useEffect(() => {
    let isMounted = true;
    async function loadProfile() {
      const effectiveUserId = user?.id || 'local-user';
      const { data } = await profileRepository.getProfile(effectiveUserId);
      if (data && isMounted) {
        setDisplayName(data.display_name);
        setDailyPrompt(getDailyPrompt(data.interests || [], new Date()));
      }
    }
    void loadProfile();
    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  // Load memories and calculate streak
  const loadData = useCallback(async () => {
    try {
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      const [memories, dates, existingToday] = await Promise.all([
        localMemoryRepository.getRecentMemories(10),
        localMemoryRepository.getAllMemoryDates(),
        typeof localMemoryRepository.getMemoryByDate === 'function'
          ? localMemoryRepository.getMemoryByDate(todayStr)
          : Promise.resolve(null),
      ]);
      setTodayMemory(existingToday);
      setSelectedMood((existingToday?.mood as MoodType) || null);
      const batchedItemsMap =
        typeof localMemoryRepository.getItemsByMemoryIds === 'function'
          ? await localMemoryRepository.getItemsByMemoryIds(memories.map((m) => m.id))
          : null;
      const memoriesWithItems = await Promise.all(
        memories.map(async (mem) => {
          try {
            const items = batchedItemsMap
              ? batchedItemsMap.get(mem.id) ?? []
              : typeof localMemoryRepository.getItemsByMemoryId === 'function'
                ? await localMemoryRepository.getItemsByMemoryId(mem.id)
                : [];
            if (Array.isArray(items) && items.length > 0) {
              const photoItem = items.find((it) => it.item_type === 'photo');
              const videoItem = items.find((it) => it.item_type === 'video');
              const textItem = items.find((it) => it.item_type === 'text');
              return {
                ...mem,
                photoUrl:
                  photoItem?.thumbnail_path ??
                  photoItem?.media_path ??
                  videoItem?.thumbnail_path ??
                  undefined,
                bodyPreview: textItem?.text_content ?? undefined,
              };
            }
          } catch {
            // Safely fallback to memory object
          }
          return mem;
        }),
      );
      setRecentMemories(memoriesWithItems);
      setStreak(calculateStreak(dates, new Date()));
      setDaysRememberedThisYear(countDaysRememberedInYear(dates, new Date()).count);
      if (isFeatureEnabled('echoes') && typeof localMemoryRepository.getAllMemories === 'function') {
        try {
          const [allMems, allItems, sealedIds] = await Promise.all([
            localMemoryRepository.getAllMemories(),
            localMemoryRepository.getAllItems(),
            capsulesRepository.getSealedMemoryIds(),
          ]);
          const itemMap = new Map<string, LocalMemoryItem[]>();
          for (const it of allItems) {
            const arr = itemMap.get(it.memory_id);
            if (arr) arr.push(it);
            else itemMap.set(it.memory_id, [it]);
          }
          const todayEchoes = findOnThisDayMemories(allMems, itemMap, sealedIds, new Date());
          setEchoes(todayEchoes);
          updateEchoesAndroidWidget(todayEchoes);
        } catch {
          // Graceful fallback in mock environments
        }
      }
      if (voiceAsr.isSupported()) {
        void voiceTranscriptionQueue.processPendingQueue();
      }
      if (isFeatureEnabled('shareSheetInbox')) {
        void consumePendingNativeShareIntent().then(async (shared) => {
          if (shared?.text) {
            await inboxRepository.enqueueSharedTextOrUrl(shared.text, 'share_sheet');
          } else if (shared?.imageUri) {
            await inboxRepository.enqueueImageItem({ uri: shared.imageUri, sourceKind: 'share_sheet' });
          }
        });
      }
    } catch {
      // Gracefully handle any read errors
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadData();
    setIsRefreshing(false);
  };

  const handleSelectTodayMood = async (mood: MoodType) => {
    haptics.selection();
    const nextMood = selectedMood === mood ? null : mood;
    setSelectedMood(nextMood);

    try {
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      const now = new Date().toISOString();
      const existing =
        todayMemory ||
        (typeof localMemoryRepository.getMemoryByDate === 'function'
          ? await localMemoryRepository.getMemoryByDate(todayStr)
          : null);

      const memId = existing?.id || crypto.generateUUID();
      const updatedRecord: LocalMemory = {
        id: memId,
        owner_id: user?.id || existing?.owner_id || 'offline_user',
        date: todayStr,
        title: existing?.title ?? null,
        mood: nextMood,
        place_name: existing?.place_name ?? null,
        latitude: existing?.latitude ?? null,
        longitude: existing?.longitude ?? null,
        is_highlight: existing?.is_highlight ?? false,
        sync_status: existing ? 'pending_update' : 'pending_insert',
        created_at: existing?.created_at || now,
        updated_at: now,
      };

      if (typeof localMemoryRepository.saveMemory === 'function') {
        await localMemoryRepository.saveMemory(updatedRecord);
        setTodayMemory(updatedRecord);
        await syncQueueRepository.enqueue({
          entity_type: 'memory',
          entity_id: memId,
          operation: existing ? 'update' : 'insert',
          payload: JSON.stringify(updatedRecord),
        });
        void syncWorker.triggerSync();
      }
    } catch {
      // Keep UI responsive offline
    }
  };

  const handleSelectAddOption = (option: AddOptionType) => {
    if (option === 'write') {
      router.push('/write' as any);
    } else if (option === 'photo') {
      router.push('/photos' as any);
    } else if (option === 'video') {
      router.push('/video' as any);
    } else if (option === 'voice') {
      router.push('/voice' as any);
    } else if (option === 'place') {
      router.push('/place' as any);
    }
  };

  const todayFormatted = format(new Date(), 'EEEE, MMMM d');
  const greetingText = getGreeting(new Date(), displayName);

  return (
    <NotebookBackground variant="subtlePaper">
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={theme.colors.primary}
            />
          }
        >
          {/* Editorial Notebook Cover Header */}
          <View style={styles.header}>
            <View style={styles.headerTitles}>
              <Text
                style={[
                  styles.dateText,
                  {
                    color: theme.colors.onSurfaceMuted,
                    fontFamily: theme.fonts.uiMedium,
                  },
                ]}
              >
                {todayFormatted}
              </Text>
              <Text
                style={[
                  styles.greetingText,
                  {
                    color: theme.colors.onSurface,
                    fontFamily: theme.fonts.uiBold,
                  },
                ]}
              >
                {greetingText}
              </Text>
            </View>
            <StreakPill daysThisYear={daysRememberedThisYear} streak={streak} />
          </View>

          {/* Today's Mood Check-In Card */}
          <PaperSurface style={styles.moodCard}>
            <Text
              style={[
                styles.moodPromptTitle,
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
                  onPress={() => void handleSelectTodayMood(mood)}
                  style={styles.moodChipSpacing}
                />
              ))}
            </ScrollView>
          </PaperSurface>

          {/* Daily Reflection Paper Note */}
          <PaperNote withTape accentEdge="pink" style={styles.promptCard}>
            <View style={styles.promptHeader}>
              <Text
                style={[
                  styles.promptCategory,
                  {
                    color: theme.colors.primary,
                    fontFamily: theme.fonts.uiBold,
                  },
                ]}
              >
                Daily Reflection
              </Text>
            </View>
            <Text
              style={[
                styles.promptText,
                {
                  color: theme.colors.onSurface,
                  fontFamily: journalFont.fontFamily,
                },
              ]}
            >
              &ldquo;{dailyPrompt.text}&rdquo;
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Write about today's prompt"
              style={({ pressed }) => [
                styles.promptButton,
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
                  params: { prompt: dailyPrompt.text },
                })
              }
            >
              <Text
                style={[
                  styles.promptButtonText,
                  {
                    color: theme.colors.onPrimary,
                    fontFamily: theme.fonts.uiBold,
                  },
                ]}
              >
                Answer Prompt
              </Text>
              <Ionicons
                name="arrow-forward"
                size={15}
                color={theme.colors.onPrimary}
              />
            </Pressable>
          </PaperNote>

          <PaperDivider ornamental />

          {/* Echoes: On This Day in Prior Years (Phase 3.2) */}
          {isFeatureEnabled('echoes') && echoes.length > 0 && (
            <PaperNote withTape accentEdge="violet" style={{ marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={{ fontSize: 12, color: theme.colors.notebook.violet, fontFamily: theme.fonts.uiBold, letterSpacing: 0.6 }}>
                  ON THIS DAY · ECHOES
                </Text>
                <Text style={{ fontSize: 12, color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium }}>
                  {echoes[0].yearsAgo} {echoes[0].yearsAgo === 1 ? 'year' : 'years'} ago
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open On This Day memory from ${echoes[0].memory.date}`}
                onPress={() =>
                  router.push({ pathname: '/day/[date]' as any, params: { date: echoes[0].memory.date } })
                }
                style={{ minHeight: 44, justifyContent: 'center', gap: 4 }}
              >
                {echoes[0].memory.title ? (
                  <Text style={{ fontSize: 16, color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold }}>
                    {echoes[0].memory.title}
                  </Text>
                ) : null}
                <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 19, color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui }}>
                  {echoes[0].previewText}
                </Text>
              </Pressable>
            </PaperNote>
          )}

          {/* Retention, Chapters & Focus Strip (Phase 3 Hub) */}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Rituals, Time Capsules, and Roulette"
              onPress={() => router.push('/retention' as any)}
              style={[
                styles.insightsBanner,
                {
                  flex: 1,
                  marginBottom: 0,
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Ionicons name="sparkles-outline" size={16} color={theme.colors.primary} />
              <Text style={{ flex: 1, fontSize: 13, color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold }}>
                Rituals & Vault
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Chapters"
              onPress={() => router.push('/chapters' as any)}
              style={[
                styles.insightsBanner,
                {
                  flex: 1,
                  marginBottom: 0,
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Ionicons name="book-outline" size={16} color={theme.colors.notebook.violet} />
              <Text style={{ flex: 1, fontSize: 13, color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold }}>
                Chapters
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Focus Timer"
              onPress={() => router.push('/focus' as any)}
              style={[
                styles.insightsBanner,
                {
                  minWidth: 88,
                  marginBottom: 0,
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Ionicons name="timer-outline" size={16} color={theme.colors.onSurface} />
              <Text style={{ fontSize: 13, color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold }}>
                Focus
              </Text>
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Share and Screenshot Inbox"
              onPress={() => router.push('/inbox' as any)}
              style={[
                styles.insightsBanner,
                {
                  flex: 1,
                  marginBottom: 0,
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Ionicons name="mail-unread-outline" size={16} color={theme.colors.primary} />
              <Text style={{ flex: 1, fontSize: 13, color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold }}>
                Share &amp; Shot Inbox
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open Sound of Day, Rant Mode, and Aesthetic Packs"
              onPress={() => router.push('/capture-hub' as any)}
              style={[
                styles.insightsBanner,
                {
                  flex: 1,
                  marginBottom: 0,
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                },
              ]}
            >
              <Ionicons name="color-wand-outline" size={16} color={theme.colors.notebook.violet} />
              <Text style={{ flex: 1, fontSize: 13, color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold }}>
                Studio &amp; Packs
              </Text>
            </Pressable>
          </View>

          {/* Compact Insights & Local AI Entry */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open Insights and Journal Summary"
            onPress={() => router.push('/insights' as any)}
            style={({ pressed }) => [
              styles.insightsBanner,
              theme.shadows.paper,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outline,
                borderRadius: theme.radii.sm,
                opacity: pressed ? 0.84 : 1,
              },
            ]}
          >
            <View style={styles.insightsBannerLeft}>
              <Ionicons
                name="sparkles-outline"
                size={18}
                color={theme.colors.notebook.violet}
              />
              <View style={styles.insightsTextCol}>
                <Text
                  style={[
                    styles.insightsTitle,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Notebook Insights & Recap
                </Text>
                <Text
                  style={[
                    styles.insightsSubtitle,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Weekly/monthly summaries, OCR photo search & journal stats
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.primary} />
          </Pressable>

          {/* Recent Memories Section */}
          <SectionHeader
            title="Recent Pages"
            actionText="Open Calendar"
            onAction={() => router.push('/(tabs)/calendar' as any)}
          />

          {recentMemories.length === 0 ? (
            <EmptyState
              icon="pencil-outline"
              message="No memories captured yet. Every day has something worth remembering."
              actionTitle="Write Today's Memory"
              onAction={() => router.push('/write' as any)}
            />
          ) : (
            <View style={styles.memoryList}>
              {recentMemories.map((mem: any, idx: number) => {
                const formattedDate = format(parseISO(mem.date), 'MMMM d, yyyy');
                return (
                  <AnimatedNotebookEntrance key={mem.id} index={idx}>
                    <MemoryCard
                      id={mem.id}
                      date={formattedDate}
                      title={mem.title ?? undefined}
                      mood={mem.mood as MoodType}
                      placeName={mem.place_name ?? undefined}
                      photoUrl={mem.photoUrl}
                      bodyPreview={mem.bodyPreview}
                      onPress={() => router.push(`/day/${mem.date}` as any)}
                    />
                  </AnimatedNotebookEntrance>
                );
              })}
            </View>
          )}
        </ScrollView>

        {/* Floating Action Button (+) */}
        <Animated.View style={[styles.fabContainer, fabPress.animatedStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add memory"
            style={({ pressed }) => [
              styles.fab,
              pressed ? theme.shadows.paper : theme.shadows.raised,
              {
                backgroundColor: theme.colors.primary,
                borderColor: theme.colors.inkOutline,
                borderWidth: 1.5,
                borderRadius: theme.radii.full,
                opacity: pressed ? 0.92 : 1,
              },
            ]}
            onPress={() => setIsAddSheetVisible((prev) => !prev)}
            onPressIn={fabPress.pressHandlers.onPressIn}
            onPressOut={fabPress.pressHandlers.onPressOut}
          >
            <Animated.View style={{ transform: [{ rotate: fabIconRotation }] }}>
              <Ionicons name="add" size={30} color={theme.colors.onPrimary} />
            </Animated.View>
          </Pressable>
        </Animated.View>

        {/* Add Sheet Modal */}
        <AddSheet
          visible={isAddSheetVisible}
          onClose={() => setIsAddSheetVisible(false)}
          onSelectOption={handleSelectAddOption}
        />
      </SafeAreaView>
    </NotebookBackground>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 96,
  },
  header: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 20,
  },
  headerTitles: {
    width: '100%',
  },
  dateText: {
    fontSize: 13,
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  greetingText: {
    fontSize: 30,
    lineHeight: 36,
  },
  moodCard: {
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  moodPromptTitle: {
    fontSize: 18,
    lineHeight: 24,
  },
  moodScroll: {
    flexDirection: 'row',
    paddingVertical: 2,
  },
  moodChipSpacing: {
    marginRight: 8,
  },
  promptCard: {
    marginTop: 4,
    marginBottom: 8,
  },
  promptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  promptCategory: {
    fontSize: 12,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  promptText: {
    fontSize: 19,
    lineHeight: 28,
    marginBottom: 16,
  },
  promptButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    gap: 8,
    alignSelf: 'flex-start',
    minHeight: 44,
  },
  promptButtonText: {
    fontSize: 14,
  },
  insightsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
    minHeight: 56,
  },
  insightsBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  insightsTextCol: {
    flex: 1,
  },
  insightsTitle: {
    fontSize: 14,
  },
  insightsSubtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  memoryList: {
    gap: 4,
    marginTop: 6,
  },
  fabContainer: {
    position: 'absolute',
    bottom: 24,
    right: 20,
  },
  fab: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
