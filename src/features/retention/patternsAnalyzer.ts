import { format, parseISO } from 'date-fns';
import { LocalMemory, LocalMemoryItem } from '@/src/features/memories/localMemoryRepository';
import { LocalTask } from '@/src/features/tasks/taskRepository';
import { TaggedMemory } from '@/src/features/organization/organizationRepository';
import { filterOutSealedMemories } from './capsulesRepository';

export const MIN_PATTERN_SAMPLE = 14;

export interface PatternCorrelation {
  id: string;
  category: 'habit' | 'tag' | 'weekday' | 'length';
  title: string;
  description: string; // Cautious, strictly non-causal phrasing
  sampleSize: number;
  strengthLabel: 'mild' | 'noticeable' | 'insufficient';
}

export interface PatternsReport {
  sufficient: boolean;
  sampleSize: number;
  requiredSampleSize: number;
  patterns: PatternCorrelation[];
  disclaimer: string;
}

const MOOD_SCORE: Record<string, number> = {
  happy: 4,
  excited: 4,
  grateful: 3.5,
  calm: 3,
};

function moodToScore(mood: string | null): number | null {
  if (!mood) return null;
  const val = MOOD_SCORE[mood.toLowerCase()];
  return typeof val === 'number' ? val : null;
}

function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 3) return null;
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  if (denom === 0) return null;
  return num / denom;
}

function strengthFromDelta(delta: number): 'mild' | 'noticeable' {
  return Math.abs(delta) >= 0.35 ? 'noticeable' : 'mild';
}

/**
 * 3.5 Patterns: Statistical associations between mood and habits, tags, weekday,
 * and writing length. Requires >= 14 mood-logged data points, surfaces sample size,
 * and avoids causal claims.
 */
export function analyzePatterns(params: {
  memories: LocalMemory[];
  itemsByMemoryId: Map<string, LocalMemoryItem[]>;
  tasks: LocalTask[];
  taggedMemories: TaggedMemory[];
  sealedMemoryIds: Set<string>;
  minSample?: number;
}): PatternsReport {
  const required = params.minSample ?? MIN_PATTERN_SAMPLE;
  const visible = filterOutSealedMemories(params.memories, params.sealedMemoryIds);
  const moodRows = visible
    .map((m) => ({ memory: m, score: moodToScore(m.mood) }))
    .filter((r): r is { memory: LocalMemory; score: number } => r.score !== null);

  const disclaimer =
    'Patterns describe observed co-occurrences in your notes, not cause and effect.';

  if (moodRows.length < required) {
    return {
      sufficient: false,
      sampleSize: moodRows.length,
      requiredSampleSize: required,
      patterns: [],
      disclaimer,
    };
  }

  const patterns: PatternCorrelation[] = [];
  const overallAvg = moodRows.reduce((s, r) => s + r.score, 0) / moodRows.length;

  // 1. Habits vs mood
  const completedDates = new Set<string>();
  const incompleteDates = new Set<string>();
  for (const t of params.tasks) {
    if (t.is_completed) completedDates.add(t.memory_date);
    else incompleteDates.add(t.memory_date);
  }
  const withCompletedHabit = moodRows.filter((r) => completedDates.has(r.memory.date));
  const withoutCompletedHabit = moodRows.filter(
    (r) => !completedDates.has(r.memory.date) && incompleteDates.has(r.memory.date),
  );
  if (withCompletedHabit.length >= 4 && withoutCompletedHabit.length >= 4) {
    const avgWith =
      withCompletedHabit.reduce((s, r) => s + r.score, 0) / withCompletedHabit.length;
    const avgWithout =
      withoutCompletedHabit.reduce((s, r) => s + r.score, 0) / withoutCompletedHabit.length;
    const diff = avgWith - avgWithout;
    if (Math.abs(diff) >= 0.1) {
      const direction = diff > 0 ? 'higher mood ratings' : 'quieter/lower mood ratings';
      patterns.push({
        id: 'pattern-habit-completion',
        category: 'habit',
        title: 'Checked habits & mood',
        description: `Across ${withCompletedHabit.length + withoutCompletedHabit.length} logged days, days with completed checklist items tended to co-occur with ${direction}.`,
        sampleSize: withCompletedHabit.length + withoutCompletedHabit.length,
        strengthLabel: strengthFromDelta(diff),
      });
    }
  }

  // 2. Top tag vs mood
  const tagsByMemory = new Map<string, Set<string>>();
  for (const tm of params.taggedMemories) {
    if (!tagsByMemory.has(tm.memoryId)) tagsByMemory.set(tm.memoryId, new Set());
    tagsByMemory.get(tm.memoryId)!.add(tm.tag);
  }
  const tagCounts = new Map<string, number[]>();
  for (const r of moodRows) {
    const tagSet = tagsByMemory.get(r.memory.id);
    if (!tagSet) continue;
    for (const tag of tagSet) {
      if (!tagCounts.has(tag)) tagCounts.set(tag, []);
      tagCounts.get(tag)!.push(r.score);
    }
  }
  let bestTag: { tag: string; scores: number[]; delta: number } | null = null;
  for (const [tag, scores] of tagCounts.entries()) {
    if (scores.length < 4) continue;
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    const delta = avg - overallAvg;
    if (!bestTag || Math.abs(delta) > Math.abs(bestTag.delta)) {
      bestTag = { tag, scores, delta };
    }
  }
  if (bestTag) {
    const tone = bestTag.delta >= 0 ? 'brighter mood check-ins' : 'calmer/quieter check-ins';
    patterns.push({
      id: `pattern-tag-${bestTag.tag}`,
      category: 'tag',
      title: `Tag #${bestTag.tag}`,
      description: `In ${bestTag.scores.length} entries tagged #${bestTag.tag} (out of ${moodRows.length} mood-logged days), this tag appeared alongside slightly ${tone}.`,
      sampleSize: moodRows.length,
      strengthLabel: strengthFromDelta(bestTag.delta),
    });
  }

  // 3. Weekday association
  const weekdayBuckets = new Map<string, number[]>();
  for (const r of moodRows) {
    const parsed = parseISO(r.memory.date);
    if (isNaN(parsed.getTime())) continue;
    const dayName = format(parsed, 'EEEE');
    if (!weekdayBuckets.has(dayName)) weekdayBuckets.set(dayName, []);
    weekdayBuckets.get(dayName)!.push(r.score);
  }
  let peakWeekday: { day: string; count: number; avg: number } | null = null;
  for (const [day, scores] of weekdayBuckets.entries()) {
    if (scores.length < 2) continue;
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    if (!peakWeekday || avg > peakWeekday.avg) {
      peakWeekday = { day, count: scores.length, avg };
    }
  }
  if (peakWeekday) {
    patterns.push({
      id: 'pattern-weekday',
      category: 'weekday',
      title: `Day of week (${peakWeekday.day}s)`,
      description: `Across ${moodRows.length} logged days, ${peakWeekday.day}s (${peakWeekday.count} entries) leaned slightly higher than your overall average.`,
      sampleSize: moodRows.length,
      strengthLabel: strengthFromDelta(peakWeekday.avg - overallAvg),
    });
  }

  // 4. Writing length correlation
  const lengths: number[] = [];
  const scoresForLen: number[] = [];
  for (const r of moodRows) {
    const items = params.itemsByMemoryId.get(r.memory.id) ?? [];
    const wordCount = items
      .filter((it) => it.item_type === 'text' || it.item_type === 'voice')
      .map((it) => (it.text_content || '') + ' ' + (it.transcript_text || ''))
      .join(' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    lengths.push(wordCount);
    scoresForLen.push(r.score);
  }
  const rVal = pearsonCorrelation(lengths, scoresForLen);
  if (rVal !== null) {
    const note =
      Math.abs(rVal) < 0.15
        ? 'showed little linear relationship between entry length and mood rating'
        : rVal > 0
          ? 'tended to feature longer reflections alongside higher mood ratings'
          : 'tended to feature longer entries on quieter/lower-mood days';
    patterns.push({
      id: 'pattern-writing-length',
      category: 'length',
      title: 'Writing length & mood',
      description: `Across ${moodRows.length} entries (r = ${rVal.toFixed(2)}), your logs ${note}.`,
      sampleSize: moodRows.length,
      strengthLabel: strengthFromDelta(rVal),
    });
  }

  return {
    sufficient: true,
    sampleSize: moodRows.length,
    requiredSampleSize: required,
    patterns,
    disclaimer,
  };
}
