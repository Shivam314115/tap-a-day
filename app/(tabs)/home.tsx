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
      setRecentMemories(memories);
      setStreak(calculateStreak(dates, new Date()));
    } catch {
      // Gracefully handle any read errors
    }
  }, []);

  // Reload on focus (e.g. after returning from Write screen)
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
    setIsAddSheetVisible(false);
    if (option === 'write') {
      router.push('/write' as any);
    } else if (option === 'photo') {
      router.push('/photos' as any);
    } else if (option === 'voice') {
      router.push('/voice' as any);
    } else if (option === 'place') {
      router.push('/place' as any);
    }
  };

  const todayFormatted = format(new Date(), 'EEEE, MMMM d');
  const greetingText = getGreeting(new Date(), displayName);

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}
    >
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
        {/* Header row: Greeting, Date, Streak */}
        <View style={styles.header}>
          <View style={styles.headerTitles}>
            <Text
              style={[
                styles.dateText,
                { color: theme.colors.onSurfaceMuted, fontFamily: 'Inter_500Medium' },
              ]}
            >
              {todayFormatted}
            </Text>
            <Text
              style={[
                styles.greetingText,
                { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
              ]}
            >
              {greetingText}
            </Text>
          </View>
          <StreakPill streak={streak} />
        </View>

        {/* Daily Prompt Card */}
        <View
          style={[
            styles.promptCard,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderColor: theme.colors.outline,
              borderRadius: theme.radii.lg,
            },
          ]}
        >
          <View style={styles.promptHeader}>
            <Ionicons
              name="sparkles-outline"
              size={18}
              color={theme.colors.primary}
            />
            <Text
              style={[
                styles.promptCategory,
                { color: theme.colors.primary, fontFamily: 'Inter_600SemiBold' },
              ]}
            >
              Daily Reflection
            </Text>
          </View>
          <Text
            style={[
              styles.promptText,
              { color: theme.colors.onSurface, fontFamily: 'Lora_400Regular' },
            ]}
          >
            &ldquo;{dailyPrompt.text}&rdquo;
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Write about today's prompt"
            style={({ pressed }) => [
              styles.promptButton,
              {
                backgroundColor: theme.colors.primary,
                borderRadius: theme.radii.full,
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
                { color: theme.colors.onPrimary, fontFamily: 'Inter_600SemiBold' },
              ]}
            >
              Answer Prompt
            </Text>
            <Ionicons
              name="arrow-forward"
              size={16}
              color={theme.colors.onPrimary}
            />
          </Pressable>
        </View>

        {/* Recent Memories Section */}
        <View style={styles.sectionHeader}>
          <Text
            style={[
              styles.sectionTitle,
              { color: theme.colors.onSurface, fontFamily: 'Lora_600SemiBold' },
            ]}
          >
            Recent Memories
          </Text>
        </View>

        {recentMemories.length === 0 ? (
          <EmptyState
            message="No memories captured yet. Every day has something worth remembering."
            actionTitle="Write Today's Memory"
            onAction={() => router.push('/write' as any)}
          />
        ) : (
          <View style={styles.memoryList}>
            {recentMemories.map((mem) => {
              const formattedDate = format(parseISO(mem.date), 'MMMM d, yyyy');
              return (
                <MemoryCard
                  key={mem.id}
                  id={mem.id}
                  date={formattedDate}
                  title={mem.title ?? undefined}
                  mood={mem.mood as MoodType}
                  placeName={mem.place_name ?? undefined}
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
          {
            backgroundColor: theme.colors.primary,
            borderRadius: theme.radii.full,
            shadowColor: theme.colors.onSurface,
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
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 90, // Leave room for floating button
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  headerTitles: {
    flex: 1,
    marginRight: 12,
  },
  dateText: {
    fontSize: 13,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  greetingText: {
    fontSize: 24,
    fontWeight: '600',
  },
  promptCard: {
    padding: 18,
    borderWidth: 1,
    marginBottom: 28,
  },
  promptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  promptCategory: {
    fontSize: 13,
    fontWeight: '600',
  },
  promptText: {
    fontSize: 17,
    lineHeight: 24,
    marginBottom: 16,
  },
  promptButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    gap: 8,
    alignSelf: 'flex-start',
  },
  promptButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  sectionHeader: {
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
  },
  memoryList: {
    gap: 8,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
});
