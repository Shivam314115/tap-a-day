import { ILocalDb, localDb } from '@/src/platform/localDb';
import { crypto } from '@/src/platform/crypto';
import {
  LocalMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import {
  buildJournalDocuments,
  rankHighlightsForSummary,
} from '@/src/features/insights/ragRetriever';
import { filterOutSealedMemories } from './capsulesRepository';

export type ChapterPresetKey = 'spring_semester' | 'summer_break' | 'fall_semester' | 'custom';

export interface LocalChapter {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  preset_key: ChapterPresetKey;
  created_at: string;
}

export interface ChapterPlaceSummary {
  placeName: string;
  count: number;
  latitude: number | null;
  longitude: number | null;
}

export interface ChapterSummaryView {
  chapter: LocalChapter;
  entryCount: number;
  photoCount: number;
  topMood: string | null;
  extractiveSentences: { date: string; sentence: string }[];
  places: ChapterPlaceSummary[];
}

export function buildSemesterPresets(year: number): {
  key: ChapterPresetKey;
  title: string;
  startDate: string;
  endDate: string;
}[] {
  return [
    {
      key: 'spring_semester',
      title: `Spring Semester ${year}`,
      startDate: `${year}-01-10`,
      endDate: `${year}-05-20`,
    },
    {
      key: 'summer_break',
      title: `Summer ${year}`,
      startDate: `${year}-05-21`,
      endDate: `${year}-08-25`,
    },
    {
      key: 'fall_semester',
      title: `Fall Semester ${year}`,
      startDate: `${year}-08-26`,
      endDate: `${year}-12-22`,
    },
  ];
}

export function buildChapterRecap(params: {
  chapter: LocalChapter;
  memories: LocalMemory[];
  itemsByMemoryId: Map<string, LocalMemoryItem[]>;
  sealedMemoryIds: Set<string>;
}): ChapterSummaryView {
  const inRange = filterOutSealedMemories(params.memories, params.sealedMemoryIds)
    .filter(
      (m) => m.date >= params.chapter.start_date && m.date <= params.chapter.end_date,
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  const docs = buildJournalDocuments(inRange, params.itemsByMemoryId);
  const highlights = rankHighlightsForSummary(docs, 1400, 6);

  let photoCount = 0;
  const moodCounts = new Map<string, number>();
  const placeMap = new Map<string, ChapterPlaceSummary>();

  for (const m of inRange) {
    if (m.mood) moodCounts.set(m.mood, (moodCounts.get(m.mood) ?? 0) + 1);
    const items = params.itemsByMemoryId.get(m.id) ?? [];
    for (const it of items) {
      if (it.item_type === 'photo') photoCount++;
    }
    const pName =
      m.place_name || items.find((i) => i.place_name)?.place_name || null;
    if (pName) {
      const existing = placeMap.get(pName);
      if (existing) {
        existing.count++;
      } else {
        const latItem = items.find((i) => i.latitude !== null && i.longitude !== null);
        placeMap.set(pName, {
          placeName: pName,
          count: 1,
          latitude: m.latitude ?? latItem?.latitude ?? null,
          longitude: m.longitude ?? latItem?.longitude ?? null,
        });
      }
    }
  }

  let topMood: string | null = null;
  let bestMoodCount = 0;
  for (const [mood, c] of moodCounts.entries()) {
    if (c > bestMoodCount) {
      topMood = mood;
      bestMoodCount = c;
    }
  }

  return {
    chapter: params.chapter,
    entryCount: inRange.length,
    photoCount,
    topMood,
    extractiveSentences: highlights.map((h) => ({ date: h.date, sentence: h.sentence })),
    places: Array.from(placeMap.values()).sort((a, b) => b.count - a.count),
  };
}

export class ChaptersRepository {
  constructor(private db: ILocalDb = localDb) {}

  async listChapters(): Promise<LocalChapter[]> {
    const rows = await this.db.getAllAsync<LocalChapter>(
      `SELECT * FROM local_chapters ORDER BY start_date DESC`,
    );
    return rows;
  }

  async saveChapter(input: {
    title: string;
    startDate: string;
    endDate: string;
    presetKey?: ChapterPresetKey;
  }): Promise<LocalChapter> {
    const chapter: LocalChapter = {
      id: crypto.generateUUID(),
      title: input.title.trim() || 'Untitled Chapter',
      start_date: input.startDate,
      end_date: input.endDate,
      preset_key: input.presetKey ?? 'custom',
      created_at: new Date().toISOString(),
    };
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_chapters (id, title, start_date, end_date, preset_key, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        chapter.id,
        chapter.title,
        chapter.start_date,
        chapter.end_date,
        chapter.preset_key,
        chapter.created_at,
      ],
    );
    return chapter;
  }

  async deleteChapter(id: string): Promise<void> {
    await this.db.runAsync(`DELETE FROM local_chapters WHERE id = ?`, [id]);
  }
}

export const chaptersRepository = new ChaptersRepository();

// --- 3.7 Day Templates & Focus Session Timer ---

export type DayTemplateId = 'exam_day' | 'gym_day' | 'trip' | 'date_night';

export interface DayTemplateSpec {
  id: DayTemplateId;
  label: string;
  icon: string;
  suggestedTitle: string;
  suggestedMood: 'happy' | 'calm' | 'excited' | 'grateful';
  suggestedTags: string[];
  bodyTemplate: string;
  checklistDefaults: string[];
}

export const DAY_TEMPLATES: DayTemplateSpec[] = [
  {
    id: 'exam_day',
    label: 'Exam Day',
    icon: 'school-outline',
    suggestedTitle: 'Exam Day Notes',
    suggestedMood: 'calm',
    suggestedTags: ['exam', 'study'],
    bodyTemplate:
      'Subject / paper:\nHow I felt going in:\nQuestions or topics that stood out:\nOne kind note to myself now that it is done:\n',
    checklistDefaults: ['Pack pens & ID', '10 min calm review', 'Rest afterwards'],
  },
  {
    id: 'gym_day',
    label: 'Gym Day',
    icon: 'barbell-outline',
    suggestedTitle: 'Movement & Training',
    suggestedMood: 'excited',
    suggestedTags: ['gym', 'workout'],
    bodyTemplate:
      'Workout focus:\nEnergy level (1-10):\nBest set or small win:\nHow my body feels right now:\n',
    checklistDefaults: ['Warm-up', 'Hydrate 2L', 'Stretch cooldown'],
  },
  {
    id: 'trip',
    label: 'Trip',
    icon: 'compass-outline',
    suggestedTitle: 'On the Road',
    suggestedMood: 'grateful',
    suggestedTags: ['trip', 'travel'],
    bodyTemplate:
      'Where I went today:\nA sound, smell, or view I want to keep:\nBest meal or pit stop:\nWho or what made the day special:\n',
    checklistDefaults: ['Save ticket / receipt', 'Pin location', 'Back up travel photos'],
  },
  {
    id: 'date_night',
    label: 'Date Night',
    icon: 'heart-outline',
    suggestedTitle: 'Evening Out',
    suggestedMood: 'happy',
    suggestedTags: ['date-night', 'grateful'],
    bodyTemplate:
      'Where we went:\nWhat made us laugh:\nA detail I want to remember years from now:\n',
    checklistDefaults: ['Snap one photo together'],
  },
];

export interface FocusSessionRecord {
  id: string;
  date: string;
  duration_sec: number;
  label: string | null;
  photo_uri: string | null;
  created_at: string;
}

export function formatFocusDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins > 0 && secs === 0) return `${mins} min`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export class FocusSessionRepository {
  constructor(private db: ILocalDb = localDb) {}

  async listSessions(): Promise<FocusSessionRecord[]> {
    return this.db.getAllAsync<FocusSessionRecord>(
      `SELECT * FROM local_focus_sessions ORDER BY created_at DESC`,
    );
  }

  /**
   * Records a focus session and creates an entry stub for `date` with duration and optional photo.
   */
  async recordSessionAsEntryStub(params: {
    date: string;
    durationSec: number;
    label?: string | null;
    photoUri?: string | null;
  }): Promise<{ session: FocusSessionRecord; memoryId: string }> {
    const now = new Date().toISOString();
    const session: FocusSessionRecord = {
      id: crypto.generateUUID(),
      date: params.date,
      duration_sec: Math.max(1, Math.round(params.durationSec)),
      label: params.label?.trim() || 'Focus Session',
      photo_uri: params.photoUri || null,
      created_at: now,
    };

    await this.db.runAsync(
      `INSERT INTO local_focus_sessions (id, date, duration_sec, label, photo_uri, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        session.id,
        session.date,
        session.duration_sec,
        session.label,
        session.photo_uri,
        session.created_at,
      ],
    );

    const repo = new LocalMemoryRepository(this.db);
    let mem = await repo.getMemoryByDate(params.date);
    if (!mem) {
      mem = {
        id: crypto.generateUUID(),
        owner_id: 'local-user',
        date: params.date,
        title: `${session.label} (${formatFocusDuration(session.duration_sec)})`,
        mood: 'calm',
        is_highlight: false,
        sync_status: 'synced',
        created_at: now,
        updated_at: now,
      };
      await repo.saveMemory(mem);
    }

    const existingItems = await repo.getItemsByMemoryId(mem.id);
    let nextOrder = existingItems.length;

    await repo.saveItem({
      id: crypto.generateUUID(),
      memory_id: mem.id,
      item_type: 'text',
      text_content: `Completed ${formatFocusDuration(session.duration_sec)} focus session: ${session.label}.`,
      media_path: null,
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: nextOrder++,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });

    if (session.photo_uri) {
      await repo.saveItem({
        id: crypto.generateUUID(),
        memory_id: mem.id,
        item_type: 'photo',
        text_content: `${session.label} snapshot`,
        media_path: session.photo_uri,
        latitude: null,
        longitude: null,
        place_name: null,
        media_source: 'external_gallery',
        order_index: nextOrder++,
        sync_status: 'synced',
        created_at: now,
        updated_at: now,
      });
    }

    return { session, memoryId: mem.id };
  }
}

export const focusSessionRepository = new FocusSessionRepository();
