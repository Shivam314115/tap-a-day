import React, { useState, useCallback, useEffect } from 'react';
import {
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
import { useTheme, MoodType } from '@/src/theme';
import {
  StreakPill,
  MemoryCard,
  EmptyState,
  AddSheet,
  AddOptionType,
  NotebookBackground,
  PaperNote,
  PaperDivider,
  SectionHeader,
} from '@/src/components';
import {
  localMemoryRepository,
  LocalMemory,
} from '@/src/features/memories/localMemoryRepository';
import { calculateStreak, StreakInfo } from '@/src/features/memories/streak';
import { getDailyPrompt, DailyPrompt } from '@/src/config/prompts';
import { useAuthStore } from '@/src/features/auth';
import { profileRepository } from '@/src/features/profile';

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
  const [recentMemories, setRecentMemories] = useState<LocalMemory[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAddSheetVisible, setIsAddSheetVisible] = useState(false);

  // Load user profile (name + interests)
  useEffect(() => {
    let isMounted = true;
    async function loadProfile() {
      if (!user?.id) return;
      const { data } = await profileRepository.getProfile(user.id);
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
      const [memories, dates] = await Promise.all([
        localMemoryRepository.getRecentMemories(10),
        localMemoryRepository.getAllMemoryDates(),
      ]);
      const memoriesWithItems = await Promise.all(
        memories.map(async (mem) => {
          try {
            if (typeof localMemoryRepository.getItemsByMemoryId === 'function') {
              const items = await localMemoryRepository.getItemsByMemoryId(mem.id);
              if (Array.isArray(items)) {
                const photoItem = items.find((it) => it.item_type === 'photo');
                const videoItem = items.find((it) => it.item_type === 'video');
                const textItem = items.find((it) => it.item_type === 'text');
                return {
                  ...mem,
                  photoUrl:
                    photoItem?.media_path ??
                    videoItem?.thumbnail_path ??
                    undefined,
                  bodyPreview: textItem?.text_content ?? undefined,
                };
              }
            }
          } catch {
            // Safely fallback to memory object
          }
          return mem;
        }),
      );
      setRecentMemories(memoriesWithItems);
      setStreak(calculateStreak(dates, new Date()));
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
                    fontFamily: theme.fonts.handwrittenNeat,
                  },
                ]}
              >
                {greetingText}
              </Text>
            </View>
            <StreakPill streak={streak} />
          </View>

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
                  fontFamily: theme.fonts.handwritten,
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
              {recentMemories.map((mem: any) => {
                const formattedDate = format(parseISO(mem.date), 'MMMM d, yyyy');
                return (
                  <MemoryCard
                    key={mem.id}
                    id={mem.id}
                    date={formattedDate}
                    title={mem.title ?? undefined}
                    mood={mem.mood as MoodType}
                    placeName={mem.place_name ?? undefined}
                    photoUrl={mem.photoUrl}
                    bodyPreview={mem.bodyPreview}
                    onPress={() => router.push(`/day/${mem.date}` as any)}
                  />
                );
              })}
            </View>
          )}
        </ScrollView>

        {/* Floating Action Button (+) */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add memory"
          style={({ pressed }) => [
            styles.fab,
            theme.shadows.raised,
            {
              backgroundColor: theme.colors.primary,
              borderColor: theme.colors.inkOutline,
              borderWidth: 1.5,
              borderRadius: theme.radii.full,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          onPress={() => setIsAddSheetVisible(true)}
        >
          <Ionicons name="add" size={30} color={theme.colors.onPrimary} />
        </Pressable>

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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 24,
  },
  headerTitles: {
    flex: 1,
    marginRight: 12,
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
  memoryList: {
    gap: 4,
    marginTop: 6,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
