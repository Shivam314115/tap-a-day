import { supabase } from '@/src/lib/supabase';
import {
  localMemoryRepository,
  LocalMemory,
  SearchFilterOptions,
} from '@/src/features/memories/localMemoryRepository';
import { isCloudSyncEnabled } from '@/src/features/sync/cloudSyncConfig';
import { MoodType } from '@/src/theme';

export interface SearchFilters {
  query?: string;
  year?: number;
  date?: string;
  mood?: MoodType;
  place?: string;
  isHighlightOnly?: boolean;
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

    const localRows = await localMemoryRepository.searchMemories(localFilters);

    return localRows.map((row) => ({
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
    }));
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
