/**
 * Canonical User Data API Formatter (`docs/USER_API_SPEC.md`)
 * Compiles structured tasks, habits, mood stats, and memories (including
 * photo OCR text & note-aware `aiContext`) ready for future external app integrations.
 */

import { statsService, StatsService } from '@/src/features/insights/statsService';
import { taskRepository, TaskRepository, HabitStatSummary, LocalTask } from '@/src/features/tasks/taskRepository';
import { LocalMemoryItem } from '@/src/features/memories/localMemoryRepository';

export interface UserApiPhotoEntry {
  id: string;
  caption: string | null;
  ocrText: string | null;
  aiContext: string | null;
}

export interface UserApiMemoryEntry {
  id: string;
  date: string;
  title: string | null;
  mood: string | null;
  placeName: string | null;
  isHighlight: boolean;
  notesCount: number;
  photos: UserApiPhotoEntry[];
}

export interface UserApiSnapshot {
  schemaVersion: '1.0';
  generatedAt: string;
  userId: string;
  summaryStats: {
    totalMemories: number;
    totalWords: number;
    currentStreak: number;
    longestStreak: number;
    dominantMood: string | null;
    ocrIndexedPhotos: number;
  };
  habits: HabitStatSummary[];
  tasks: {
    id: string;
    date: string;
    title: string;
    completed: boolean;
    habitKey: string | null;
    completedAt: string | null;
  }[];
  memories: UserApiMemoryEntry[];
}

export async function buildUserApiSnapshot(options: {
  userId?: string;
  statsSvc?: StatsService;
  taskRepo?: TaskRepository;
} = {}): Promise<UserApiSnapshot> {
  const statsSvc = options.statsSvc ?? statsService;
  const taskRepo = options.taskRepo ?? taskRepository;

  const [{ stats, memories, itemsByMemoryId }, tasks, habits] = await Promise.all([
    statsSvc.computeStats('all'),
    taskRepo.getAllTasks(),
    taskRepo.getHabitStats(),
  ]);

  const formattedMemories: UserApiMemoryEntry[] = memories.map((m) => {
    const items: LocalMemoryItem[] = itemsByMemoryId.get(m.id) || [];
    const notesCount = items.filter((i) => i.item_type === 'text' && i.text_content?.trim()).length;
    const photos: UserApiPhotoEntry[] = items
      .filter((i) => i.item_type === 'photo')
      .map((p) => ({
        id: p.id,
        caption: p.text_content ?? null,
        ocrText: p.ocr_text ?? null,
        aiContext: p.ai_context ?? null,
      }));

    return {
      id: m.id,
      date: m.date,
      title: m.title ?? null,
      mood: m.mood ?? null,
      placeName: m.place_name ?? null,
      isHighlight: m.is_highlight,
      notesCount,
      photos,
    };
  });

  return {
    schemaVersion: '1.0',
    generatedAt: new Date().toISOString(),
    userId: options.userId || 'local_user',
    summaryStats: {
      totalMemories: stats.totalMemories,
      totalWords: stats.totalWords,
      currentStreak: stats.streak.current,
      longestStreak: stats.streak.longest,
      dominantMood: stats.dominantMood?.mood ?? null,
      ocrIndexedPhotos: stats.mediaCounts.ocrIndexedPhotos,
    },
    habits,
    tasks: tasks.map((t: LocalTask) => ({
      id: t.id,
      date: t.memory_date,
      title: t.title,
      completed: t.is_completed,
      habitKey: t.habit_key,
      completedAt: t.completed_at,
    })),
    memories: formattedMemories,
  };
}
