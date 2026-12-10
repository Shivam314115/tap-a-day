/**
 * Zero-Hallucination SQLite User Stats Engine
 * Single-pass O(N + M) aggregation over local memories, items, moods, places,
 * streaks, and scanned photo OCR coverage.
 */

import { format, parseISO, subDays } from 'date-fns';
import {
  LocalMemory,
  LocalMemoryItem,
  localMemoryRepository,
  LocalMemoryRepository,
} from '@/src/features/memories/localMemoryRepository';
import { calculateStreak, StreakInfo } from '@/src/features/memories/streak';
import { moodPalette, MoodType, MOOD_KEYS } from '@/src/theme';

export type StatsPeriod = 'week' | 'month' | 'year' | 'all';

export interface MoodStat {
  mood: MoodType;
  label: string;
  count: number;
  percentage: number;
}

export interface PlaceStat {
  name: string;
  count: number;
}

export interface MediaCountsStat {
  photos: number;
  videos: number;
  voice: number;
  places: number;
  ocrIndexedPhotos: number;
  totalVoiceSec: number;
}

export interface JournalStats {
  period: StatsPeriod;
  periodKey: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  totalMemories: number;
  totalWords: number;
  avgWordsPerEntry: number;
  highlightsCount: number;
  streak: StreakInfo;
  mediaCounts: MediaCountsStat;
  moodBreakdown: MoodStat[];
  dominantMood: MoodStat | null;
  topPlaces: PlaceStat[];
  mostActiveWeekday: string | null;
  sourceFingerprint: string;
}

export interface PeriodWindow {
  period: StatsPeriod;
  periodKey: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function countWords(text?: string | null): number {
  if (!text) return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function getPeriodWindow(period: StatsPeriod, now: Date = new Date()): PeriodWindow {
  const todayStr = format(now, 'yyyy-MM-dd');

  if (period === 'week') {
    const startStr = format(subDays(now, 6), 'yyyy-MM-dd');
    return {
      period,
      periodKey: `week:${startStr}..${todayStr}`,
      periodLabel: 'Past 7 Days',
      startDate: startStr,
      endDate: todayStr,
    };
  }

  if (period === 'month') {
    const monthPrefix = format(now, 'yyyy-MM');
    return {
      period,
      periodKey: monthPrefix,
      periodLabel: format(now, 'MMMM yyyy'),
      startDate: `${monthPrefix}-01`,
      endDate: `${monthPrefix}-31`,
    };
  }

  if (period === 'year') {
    const yearStr = format(now, 'yyyy');
    return {
      period,
      periodKey: yearStr,
      periodLabel: yearStr,
      startDate: `${yearStr}-01-01`,
      endDate: `${yearStr}-12-31`,
    };
  }

  return {
    period: 'all',
    periodKey: 'all',
    periodLabel: 'All Time',
    startDate: '0000-01-01',
    endDate: '9999-12-31',
  };
}

export class StatsService {
  constructor(private repo: LocalMemoryRepository = localMemoryRepository) {}

  async computeStats(
    period: StatsPeriod = 'month',
    now: Date = new Date(),
  ): Promise<{
    stats: JournalStats;
    memories: LocalMemory[];
    itemsByMemoryId: Map<string, LocalMemoryItem[]>;
  }> {
    const window = getPeriodWindow(period, now);
    const [rawMemories, allItems, sealedIds] = await Promise.all([
      this.repo.getAllMemories(),
      this.repo.getAllItems(),
      typeof this.repo.getActiveSealedMemoryIds === 'function'
        ? this.repo.getActiveSealedMemoryIds(format(now, 'yyyy-MM-dd'))
        : Promise.resolve(new Set<string>()),
    ]);
    const allMemories = rawMemories.filter((m) => !sealedIds.has(m.id));

    const streak = calculateStreak(
      allMemories.map((m) => m.date),
      now,
    );

    const memories = allMemories.filter(
      (m) => m.date >= window.startDate && m.date <= window.endDate,
    );

    const memoryIdSet = new Set(memories.map((m) => m.id));
    const itemsByMemoryId = new Map<string, LocalMemoryItem[]>();
    for (const item of allItems) {
      if (!memoryIdSet.has(item.memory_id)) continue;
      const list = itemsByMemoryId.get(item.memory_id);
      if (list) list.push(item);
      else itemsByMemoryId.set(item.memory_id, [item]);
    }

    let totalWords = 0;
    let highlightsCount = 0;
    let latestUpdatedAt = '';
    const moodCounts = new Map<MoodType, number>();
    const placeCounts = new Map<string, number>();
    const weekdayCounts = new Map<string, number>();

    const mediaCounts: MediaCountsStat = {
      photos: 0,
      videos: 0,
      voice: 0,
      places: 0,
      ocrIndexedPhotos: 0,
      totalVoiceSec: 0,
    };

    for (const mem of memories) {
      if (mem.is_highlight) highlightsCount++;
      if (mem.updated_at > latestUpdatedAt) latestUpdatedAt = mem.updated_at;

      totalWords += countWords(mem.title);

      if (mem.mood && (MOOD_KEYS as string[]).includes(mem.mood)) {
        const moodKey = mem.mood as MoodType;
        moodCounts.set(moodKey, (moodCounts.get(moodKey) || 0) + 1);
      }

      if (mem.place_name && mem.place_name.trim()) {
        const cleanPlace = mem.place_name.trim();
        placeCounts.set(cleanPlace, (placeCounts.get(cleanPlace) || 0) + 1);
      }

      try {
        const weekdayIdx = parseISO(mem.date).getDay();
        const weekdayName = WEEKDAY_NAMES[weekdayIdx];
        if (weekdayName) {
          weekdayCounts.set(weekdayName, (weekdayCounts.get(weekdayName) || 0) + 1);
        }
      } catch {
        // Ignore malformed date
      }

      const memItems = itemsByMemoryId.get(mem.id) || [];
      for (const item of memItems) {
        if (item.updated_at > latestUpdatedAt) latestUpdatedAt = item.updated_at;

        if (item.item_type === 'text') {
          totalWords += countWords(item.text_content);
        } else if (item.item_type === 'photo') {
          mediaCounts.photos++;
          if (item.ocr_status === 'done' && item.ocr_text?.trim()) {
            mediaCounts.ocrIndexedPhotos++;
          }
          totalWords += countWords(item.text_content);
        } else if (item.item_type === 'video') {
          mediaCounts.videos++;
          totalWords += countWords(item.text_content);
        } else if (item.item_type === 'voice') {
          mediaCounts.voice++;
          mediaCounts.totalVoiceSec += Number(item.duration_sec) || 0;
          totalWords += countWords(item.text_content);
        } else if (item.item_type === 'place') {
          mediaCounts.places++;
          if (
            item.place_name &&
            item.place_name.trim() &&
            item.place_name.trim() !== mem.place_name?.trim()
          ) {
            const p = item.place_name.trim();
            placeCounts.set(p, (placeCounts.get(p) || 0) + 1);
          }
        }
      }
    }

    const totalMoodTagged = Array.from(moodCounts.values()).reduce((a, b) => a + b, 0);
    const moodBreakdown: MoodStat[] = Array.from(moodCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([mood, count]) => ({
        mood,
        label: moodPalette[mood].label,
        count,
        percentage: totalMoodTagged > 0 ? Math.round((count / totalMoodTagged) * 100) : 0,
      }));

    const topPlaces: PlaceStat[] = Array.from(placeCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));

    let mostActiveWeekday: string | null = null;
    let bestWeekdayCount = 0;
    for (const [day, count] of weekdayCounts.entries()) {
      if (count > bestWeekdayCount) {
        bestWeekdayCount = count;
        mostActiveWeekday = day;
      }
    }

    const totalMemories = memories.length;
    const avgWordsPerEntry =
      totalMemories > 0 ? Math.round(totalWords / totalMemories) : 0;

    let scopedItemsCount = 0;
    for (const arr of itemsByMemoryId.values()) scopedItemsCount += arr.length;

    const sourceFingerprint = [
      totalMemories,
      scopedItemsCount,
      mediaCounts.ocrIndexedPhotos,
      highlightsCount,
      latestUpdatedAt || 'empty',
    ].join(':');

    return {
      stats: {
        period,
        periodKey: window.periodKey,
        periodLabel: window.periodLabel,
        startDate: window.startDate,
        endDate: window.endDate,
        totalMemories,
        totalWords,
        avgWordsPerEntry,
        highlightsCount,
        streak,
        mediaCounts,
        moodBreakdown,
        dominantMood: moodBreakdown[0] ?? null,
        topPlaces,
        mostActiveWeekday,
        sourceFingerprint,
      },
      memories,
      itemsByMemoryId,
    };
  }
}

export const statsService = new StatsService();
