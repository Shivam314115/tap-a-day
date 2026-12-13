import { supabase } from '@/src/lib/supabase';
import {
  localMemoryRepository,
  LocalMemory,
  SearchFilterOptions,
} from '@/src/features/memories/localMemoryRepository';
import { isCloudSyncEnabled } from '@/src/features/sync/cloudSyncConfig';
import { MoodType } from '@/src/theme';
import { taskRepository } from '@/src/features/tasks/taskRepository';
import { organizationRepository } from '@/src/features/organization/organizationRepository';

export interface SearchFilters {
  query?: string;
  year?: number;
  date?: string;
  mood?: MoodType;
  place?: string;
  isHighlightOnly?: boolean;
  tag?: string;
  collectionId?: string;
  pinnedOnly?: boolean;
}

export interface SearchResult {
  id: string;
  date: string; // YYYY-MM-DD
  title: string | null;
  mood: MoodType | null;
  place_name: string | null;
  snippet?: string | null;
  is_highlight: boolean;
  has_photo: boolean;
  has_video?: boolean;
  has_voice: boolean;
  is_offline_result?: boolean;
  is_pinned?: boolean;
  tags?: string[];
}

export interface DateStatusResult {
  exists: boolean;
  memory: LocalMemory | null;
}

export class SearchService {
  /**
   * Searches memories matching keywords, date/year, place, or mood filters.
   * Local-first: queries local SQLite database directly while cloud sync is deferred to Paid Tier.
   */
  async search(filters: SearchFilters = {}): Promise<SearchResult[]> {
    if (isCloudSyncEnabled()) {
      try {
        const results = await this.searchRemote(filters);
        if (results !== null && results.length > 0) {
          return results;
        }
      } catch {
        // Remote search failed (offline, timeout, etc.) -> fall back to local
      }
    }

    return this.searchLocal(filters);
  }

  /**
   * Attempts remote Postgres full-text search with filters.
   */
  async searchRemote(filters: SearchFilters): Promise<SearchResult[] | null> {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
      return null; // Not logged in, use local
    }

    let queryBuilder = supabase
      .from('memories')
      .select(
        'id, memory_date, title, mood, place_name, is_highlight, memory_items(id, type, body, place_name)',
      )
      .order('memory_date', { ascending: false });

    if (filters.date) {
      queryBuilder = queryBuilder.eq('memory_date', filters.date);
    } else if (filters.year) {
      queryBuilder = queryBuilder
        .gte('memory_date', `${filters.year}-01-01`)
        .lte('memory_date', `${filters.year}-12-31`);
    }

    if (filters.mood) {
      queryBuilder = queryBuilder.eq('mood', filters.mood);
    }

    if (filters.isHighlightOnly) {
      queryBuilder = queryBuilder.eq('is_highlight', true);
    }

    if (filters.place && filters.place.trim().length > 0) {
      queryBuilder = queryBuilder.ilike('place_name', `%${filters.place.trim()}%`);
    }

    if (filters.query && filters.query.trim().length > 0) {
      const q = filters.query.trim();
      // Use Postgres textSearch on search column or ilike fallback
      try {
        queryBuilder = queryBuilder.textSearch('search', q, {
          type: 'websearch',
          config: 'english',
        });
      } catch {
        queryBuilder = queryBuilder.or(`title.ilike.%${q}%,place_name.ilike.%${q}%`);
      }
    }

    const { data, error } = await queryBuilder;
    if (error || !data) {
      return null;
    }

    return data.map((row: any) => {
      const items: any[] = row.memory_items || [];
      let snippet: string | null = null;
      let hasPhoto = false;
      let hasVideo = false;
      let hasVoice = false;

      for (const item of items) {
        const itemType = item.type || item.item_type;
        if (itemType === 'photo') hasPhoto = true;
        if (itemType === 'video') hasVideo = true;
        if (itemType === 'voice') hasVoice = true;

        const text = item.body || item.text_content;
        if (filters.query && text && !snippet) {
          const lowerText = text.toLowerCase();
          const lowerQ = filters.query.toLowerCase();
          const matchIdx = lowerText.indexOf(lowerQ);
          if (matchIdx !== -1) {
            const start = Math.max(0, matchIdx - 20);
            const end = Math.min(text.length, matchIdx + filters.query.length + 40);
            const prefix = start > 0 ? '...' : '';
            const suffix = end < text.length ? '...' : '';
            snippet = `${prefix}${text.substring(start, end).trim()}${suffix}`;
          }
        }
      }

      if (!snippet && items.length > 0) {
        const firstText = items.find(
          (i) => (i.type === 'text' || i.item_type === 'text') && (i.body || i.text_content),
        );
        const text = firstText?.body || firstText?.text_content;
        if (text) {
          snippet =
            text.length > 80
              ? `${text.substring(0, 80).trim()}...`
              : text;
        }
      }

      return {
        id: row.id,
        date: row.memory_date || row.date,
        title: row.title ?? null,
        mood: (row.mood as MoodType) ?? null,
        place_name: row.place_name ?? null,
        is_highlight: Boolean(row.is_highlight),
        snippet,
        has_photo: hasPhoto,
        has_video: hasVideo,
        has_voice: hasVoice,
        is_offline_result: false,
      };
    });
  }

  /**
   * Performs offline search against local SQLite database.
   */
  async searchLocal(filters: SearchFilters): Promise<SearchResult[]> {
    const localFilters: SearchFilterOptions = {
      query: filters.query,
      year: filters.year,
      date: filters.date,
      mood: filters.mood,
      place: filters.place,
      isHighlightOnly: filters.isHighlightOnly,
    };

    const sealedIds =
      typeof localMemoryRepository.getActiveSealedMemoryIds === 'function'
        ? await localMemoryRepository.getActiveSealedMemoryIds()
        : new Set<string>();
    const localRows = await localMemoryRepository.searchMemories(localFilters);
    const results = localRows
      .filter((row) => !sealedIds.has(row.id))
      .map((row) => ({
      id: row.id,
      date: row.date,
      title: row.title,
      mood: (row.mood as MoodType) || null,
      place_name: row.place_name,
      is_highlight: row.is_highlight,
      snippet: row.snippet,
      has_photo: row.has_photo,
      has_video: row.has_video ?? false,
      has_voice: row.has_voice,
      is_offline_result: true,
      is_pinned: row.is_pinned ?? false,
    }));

    const query = filters.query?.trim().toLocaleLowerCase();
    if (query) {
      const existingIds = new Set(results.map((r) => r.id));
      const existingDates = new Set(results.map((r) => r.date));
      const [tasks, taggedMemories] = await Promise.all([
        taskRepository.getAllTasks(),
        organizationRepository.getAllTaggedMemories(),
      ]);
      const candidates = new Map<
        string,
        { memoryId?: string; date?: string; snippet: string }
      >();
      tasks
        .filter((task) => task.title.toLocaleLowerCase().includes(query))
        .forEach((task) => {
          if (existingDates.has(task.memory_date)) return;
          candidates.set(`date:${task.memory_date}`, {
            date: task.memory_date,
            snippet: `Task: ${task.title}`,
          });
        });
      taggedMemories
        .filter((entry) => entry.tag.toLocaleLowerCase().includes(query))
        .forEach((entry) => {
          if (existingIds.has(entry.memoryId)) return;
          const key = `memory:${entry.memoryId}`;
          if (!candidates.has(key)) {
            candidates.set(key, {
              memoryId: entry.memoryId,
              snippet: `Tag: ${entry.tag}`,
            });
          }
        });

      const resolvedMems: { mem: LocalMemory; snippet: string }[] = [];
      for (const candidate of candidates.values()) {
        if (resolvedMems.length >= 60) break;
        const memory = candidate.memoryId
          ? await localMemoryRepository.getMemoryById(candidate.memoryId)
          : candidate.date
            ? await localMemoryRepository.getMemoryByDate(candidate.date)
            : null;
        if (!memory || sealedIds.has(memory.id) || existingIds.has(memory.id)) continue;
        if (filters.date && memory.date !== filters.date) continue;
        if (filters.year && !memory.date.startsWith(`${filters.year}-`)) continue;
        if (filters.mood && memory.mood !== filters.mood) continue;
        if (
          filters.place &&
          !memory.place_name?.toLocaleLowerCase().includes(filters.place.toLocaleLowerCase())
        ) continue;
        if (filters.isHighlightOnly && !memory.is_highlight) continue;
        existingIds.add(memory.id);
        resolvedMems.push({ mem: memory, snippet: candidate.snippet });
      }

      if (resolvedMems.length > 0) {
        const itemsMap =
          typeof localMemoryRepository.getItemsByMemoryIds === 'function'
            ? await localMemoryRepository.getItemsByMemoryIds(
                resolvedMems.map((r) => r.mem.id),
              )
            : new Map();
        for (const { mem: memory, snippet } of resolvedMems) {
          const items =
            itemsMap.get(memory.id) ??
            (await localMemoryRepository.getItemsByMemoryId(memory.id));
          results.push({
            id: memory.id,
            date: memory.date,
            title: memory.title,
            mood: (memory.mood as MoodType) ?? null,
            place_name: memory.place_name ?? null,
            is_highlight: memory.is_highlight,
            snippet,
            has_photo: items.some((item: any) => item.item_type === 'photo'),
            has_video: items.some((item: any) => item.item_type === 'video'),
            has_voice: items.some((item: any) => item.item_type === 'voice'),
            is_offline_result: true,
            is_pinned: memory.is_pinned ?? false,
          });
        }
      }
    }

    let filtered = results;
    if (filters.tag) {
      const tagged = await organizationRepository.getAllTaggedMemories();
      const memoryIds = new Set(
        tagged
          .filter((entry) => entry.tag.toLocaleLowerCase() === filters.tag!.toLocaleLowerCase())
          .map((entry) => entry.memoryId),
      );
      filtered = filtered.filter((result) => memoryIds.has(result.id));
    }
    if (filters.collectionId) {
      const memoryIds = new Set(
        await organizationRepository.getMemoryIdsForCollection(filters.collectionId),
      );
      filtered = filtered.filter((result) => memoryIds.has(result.id));
    }
    if (filters.pinnedOnly) {
      const pinned = await Promise.all(
        filtered.map(async (result) => ({
          result,
          memory: await localMemoryRepository.getMemoryById(result.id),
        })),
      );
      filtered = pinned
        .filter(({ memory }) => Boolean(memory?.is_pinned))
        .map(({ result }) => ({ ...result, is_pinned: true }));
    }

    return filtered.sort((a, b) => b.date.localeCompare(a.date));
  }

  /**
   * Checks whether a memory exists for the given date (T10.2 Jump to Date).
   */
  async checkDateStatus(date: string): Promise<DateStatusResult> {
    const memory = await localMemoryRepository.getMemoryByDate(date);
    return {
      exists: Boolean(memory),
      memory,
    };
  }
}

export const searchService = new SearchService();
