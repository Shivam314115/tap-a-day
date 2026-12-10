import { format, subYears } from 'date-fns';
import { NativeModules, Platform } from 'react-native';
import { LocalMemory, LocalMemoryItem } from '@/src/features/memories/localMemoryRepository';
import { ILocalDb } from '@/src/platform/localDb';
import {
  buildJournalDocuments,
  retrieveRelevantPassagesWithFts,
} from '@/src/features/insights/ragRetriever';
import { notifications } from '@/src/platform/notifications';
import { filterOutSealedMemories } from './capsulesRepository';

export interface EchoMemoryMatch {
  memory: LocalMemory;
  yearsAgo: number;
  previewText: string;
  firstPhotoPath: string | null;
}

export interface RelatedMemoryMatch {
  memoryId: string;
  date: string;
  title: string | null;
  snippet: string;
  score: number;
}

export interface PastYouQuote {
  date: string;
  sentence: string;
}

export interface PastYouLetter {
  monthLabel: string;
  priorYear: number;
  quotes: PastYouQuote[];
}

function getPreviewSnippet(items: LocalMemoryItem[]): { previewText: string; firstPhotoPath: string | null } {
  const firstText = items.find((i) => i.item_type === 'text' && i.text_content?.trim());
  const firstVoice = items.find((i) => i.item_type === 'voice' && i.transcript_text?.trim());
  const firstPhoto = items.find((i) => i.item_type === 'photo' && i.media_path);
  const raw =
    firstText?.text_content?.trim() ||
    firstVoice?.transcript_text?.trim() ||
    firstPhoto?.ocr_text?.trim() ||
    '';
  const previewText = raw.length > 140 ? `${raw.slice(0, 137).trim()}...` : raw;
  return {
    previewText,
    firstPhotoPath: firstPhoto?.media_path ?? null,
  };
}

/**
 * 3.2 Echoes: "On this day" memories matching calendar MM-DD across prior years.
 */
export function findOnThisDayMemories(
  memories: LocalMemory[],
  itemsByMemoryId: Map<string, LocalMemoryItem[]>,
  sealedMemoryIds: Set<string>,
  referenceDate: Date = new Date(),
): EchoMemoryMatch[] {
  const refYear = referenceDate.getFullYear();
  const monthDay = format(referenceDate, 'MM-dd');
  const visible = filterOutSealedMemories(memories, sealedMemoryIds);

  const matches: EchoMemoryMatch[] = [];
  for (const m of visible) {
    if (m.date.length !== 10) continue;
    const yr = parseInt(m.date.slice(0, 4), 10);
    if (isNaN(yr) || yr >= refYear) continue;
    if (m.date.slice(5) !== monthDay) continue;

    const items = itemsByMemoryId.get(m.id) ?? [];
    const { previewText, firstPhotoPath } = getPreviewSnippet(items);
    matches.push({
      memory: m,
      yearsAgo: refYear - yr,
      previewText: previewText || m.title || 'A remembered page from this date.',
      firstPhotoPath,
    });
  }

  return matches.sort((a, b) => a.yearsAgo - b.yearsAgo);
}

/**
 * Syncs today's top Echo into Android home-screen widget SharedPreferences if native bridge is present.
 */
export function updateEchoesAndroidWidget(echoes: EchoMemoryMatch[]): void {
  if (Platform.OS !== 'android') return;
  try {
    const widgetModule = (
      NativeModules as Record<string, { updateEcho?: (label: string, date: string) => void }>
    )?.TapADayWidgetModule;
    if (!widgetModule?.updateEcho) return;
    if (echoes.length === 0) {
      widgetModule.updateEcho('', '');
      return;
    }
    const top = echoes[0];
    const label = `On this day ${top.yearsAgo}y ago: ${top.memory.title || top.previewText}`.slice(0, 80);
    widgetModule.updateEcho(label, top.memory.date);
  } catch {
    // Graceful no-op when native widget bridge is absent
  }
}

export async function scheduleEchoesDailyNotification(
  enabled: boolean,
  echoCount: number,
  hour = 9,
  minute = 30,
): Promise<string | null> {
  if (!enabled || echoCount <= 0 || !notifications.scheduleIdentifiedDailyNotificationAsync) {
    return null;
  }
  return notifications.scheduleIdentifiedDailyNotificationAsync(
    hour,
    minute,
    'On This Day in Your Journal',
    `You have ${echoCount} ${echoCount === 1 ? 'memory' : 'memories'} from earlier years on this date.`,
    { route: '/retention' },
  );
}

/**
 * 3.2 Editor "Related memories" panel using SQLite FTS5 + TF-IDF similarity.
 */
export async function findRelatedMemories(params: {
  db: ILocalDb;
  currentMemoryId: string | null;
  currentDate: string;
  draftText: string;
  allMemories: LocalMemory[];
  itemsByMemoryId: Map<string, LocalMemoryItem[]>;
  sealedMemoryIds: Set<string>;
  limit?: number;
}): Promise<RelatedMemoryMatch[]> {
  const query = params.draftText.trim();
  if (query.length < 8) return [];

  const candidateMemories = filterOutSealedMemories(
    params.allMemories,
    params.sealedMemoryIds,
  ).filter((m) => m.id !== params.currentMemoryId && m.date !== params.currentDate);

  if (candidateMemories.length === 0) return [];

  const docs = buildJournalDocuments(candidateMemories, params.itemsByMemoryId);
  const { passages } = await retrieveRelevantPassagesWithFts(
    params.db,
    query,
    docs,
    1200,
    params.limit ?? 4,
  );

  return passages.map((p) => ({
    memoryId: p.memoryId,
    date: p.date,
    title: p.title,
    snippet: p.excerpt,
    score: p.score,
  }));
}

function splitStrictSentences(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.replace(/^[-*>#\s]+/, '').trim())
    .filter((s) => s.length >= 15 && s.length <= 240);
}

/**
 * 3.8 Past-You Letters: Monthly letter constructed strictly from the user's own
 * sentences written exactly one year earlier, quoted verbatim with dates. Zero generated text.
 */
export function composePastYouLetter(
  memories: LocalMemory[],
  itemsByMemoryId: Map<string, LocalMemoryItem[]>,
  sealedMemoryIds: Set<string>,
  referenceDate: Date = new Date(),
  maxQuotes = 5,
): PastYouLetter | null {
  const oneYearAgo = subYears(referenceDate, 1);
  const targetYear = oneYearAgo.getFullYear();
  const targetMonthPrefix = format(oneYearAgo, 'yyyy-MM');
  const exactOneYearAgoDate = format(oneYearAgo, 'yyyy-MM-dd');

  const visible = filterOutSealedMemories(memories, sealedMemoryIds).filter((m) =>
    m.date.startsWith(targetMonthPrefix),
  );

  if (visible.length === 0) return null;

  // Prefer the exact calendar day one year earlier first, then remaining days in that month
  const ordered = [...visible].sort((a, b) => {
    if (a.date === exactOneYearAgoDate && b.date !== exactOneYearAgoDate) return -1;
    if (b.date === exactOneYearAgoDate && a.date !== exactOneYearAgoDate) return 1;
    return a.date.localeCompare(b.date);
  });

  const quotes: PastYouQuote[] = [];
  const seen = new Set<string>();

  for (const m of ordered) {
    const items = itemsByMemoryId.get(m.id) ?? [];
    const textSources: string[] = [];
    for (const item of items) {
      if (item.item_type === 'text' && item.text_content) {
        textSources.push(item.text_content);
      } else if (item.item_type === 'voice' && item.transcript_text) {
        textSources.push(item.transcript_text);
      }
    }

    for (const src of textSources) {
      const sentences = splitStrictSentences(src);
      for (const s of sentences) {
        const key = s.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        quotes.push({ date: m.date, sentence: s });
        if (quotes.length >= maxQuotes) {
          return {
            monthLabel: format(oneYearAgo, 'MMMM yyyy'),
            priorYear: targetYear,
            quotes,
          };
        }
      }
    }
  }

  if (quotes.length === 0) return null;

  return {
    monthLabel: format(oneYearAgo, 'MMMM yyyy'),
    priorYear: targetYear,
    quotes,
  };
}
