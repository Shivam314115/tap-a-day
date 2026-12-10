import { format, subDays, parseISO } from 'date-fns';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import { MoodType } from '@/src/theme';
import { rebuildFtsIndex } from '@/src/features/insights/ftsIndex';

export interface DevSeedOptions {
  entryCount?: number;
  baseDate?: string; // YYYY-MM-DD
  seed?: number;
  includeTenMediaDay?: boolean;
  clearExisting?: boolean;
}

export interface DevSeedSummary {
  memoriesCreated: number;
  itemsCreated: number;
  tasksCreated: number;
  tagsCreated: number;
  memoryTagsCreated: number;
  collectionsCreated: number;
  tenMediaDayDate: string | null;
  earliestDate: string;
  latestDate: string;
  elapsedMs: number;
}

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

const TAG_POOL = [
  'coffee',
  'work',
  'family',
  'travel',
  'fitness',
  'books',
  'music',
  'food',
  'gratitude',
  'study',
  'nature',
  'friends',
];

const PLACE_POOL = [
  { name: 'Blue Bottle Cafe', lat: 37.7765, lng: -122.4233 },
  { name: 'Dolores Park', lat: 37.7596, lng: -122.4269 },
  { name: 'City Library', lat: 37.7792, lng: -122.4158 },
  { name: 'Home Desk', lat: 37.768, lng: -122.431 },
  { name: 'Riverside Trail', lat: 37.781, lng: -122.442 },
  { name: 'Neighborhood Gym', lat: 37.764, lng: -122.419 },
  { name: 'Train Station', lat: 37.7764, lng: -122.3943 },
  { name: 'Ramen House', lat: 37.7851, lng: -122.4321 },
];

const NOTE_TOPICS = [
  'Finished reading two chapters over an iced oat latte before the morning standup.',
  'Long walk along the river trail at dusk; the air felt crisp and quiet.',
  'Cooked spicy miso ramen from scratch and called Mom to catch up.',
  'Wrapped up the quarterly sprint demo and celebrated with team tacos.',
  'Rain tapped against the window all afternoon while sketching layout ideas.',
  'Early gym session followed by stretching and twenty minutes of meditation.',
  'Met Sam at the bookstore and picked up a vintage field journal.',
  'Quiet evening sorting old travel photos and planning the coastal weekend.',
  'Reviewed exam notes in the library third floor reading room.',
  'Caught an acoustic set downtown; the final encore had everyone singing.',
];

const OCR_SNIPPETS = [
  'RECEIPT NO 4821 BLUE BOTTLE COFFEE OAT LATTE $6.25 CROISSANT $5.00 TOTAL $11.25',
  'BOARDING PASS GATE B14 SEAT 12A SAN FRANCISCO TO SEATTLE 08:45 AM',
  'BOOKSTORE RECEIPT PAPERBACK FIELD NOTES $14.95 TAX $1.27 TOTAL $16.22',
  'LIBRARY DUE DATE 2026-12-20 CALL NUMBER QA76.73 DESIGNING LOCAL SYSTEMS',
  'CONCERT TICKET ROW G SEAT 18 DOORS OPEN 7:30 PM',
  'PHARMACY PICKUP VITAMIN D3 2000IU TAKE ONCE DAILY WITH BREAKFAST',
];

const TASK_TITLES = [
  'Read 20 pages before bed',
  'Evening 30-minute walk',
  'Drink 2L water',
  '10-minute breathing meditation',
  'Write three gratitude lines',
  'Call dentist to confirm appointment',
  'Backup weekend photos',
  'Review grocery list',
];

const HABIT_KEYS = ['read', 'walk', 'water', 'meditate', 'journal'];

const COLLECTION_NAMES = ['Quiet Mornings', 'Trips & Trails', 'Receipts & Tickets'];

function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

export async function seedDevDataset(
  db: ILocalDb = localDb,
  options: DevSeedOptions = {},
): Promise<DevSeedSummary> {
  const startedAt = Date.now();
  const entryCount = Math.max(1, options.entryCount ?? 2000);
  const baseDateStr = options.baseDate ?? '2026-12-08';
  const baseDate = parseISO(baseDateStr);
  const rng = createPrng(options.seed ?? 20261208);
  const includeTenMediaDay = options.includeTenMediaDay ?? true;
  const nowIso = new Date().toISOString();

  if (options.clearExisting) {
    await db.execAsync(`
      DELETE FROM local_collection_memories;
      DELETE FROM local_collections;
      DELETE FROM local_memory_tags;
      DELETE FROM local_tags;
      DELETE FROM local_tasks;
      DELETE FROM local_habits;
      DELETE FROM local_memory_items;
      DELETE FROM local_memories;
    `);
  }

  let usedTx = false;
  try {
    await db.execAsync('BEGIN TRANSACTION');
    usedTx = true;
  } catch {
    usedTx = false;
  }

  let memoriesCreated = 0;
  let itemsCreated = 0;
  let tasksCreated = 0;
  let tagsCreated = 0;
  let memoryTagsCreated = 0;
  let collectionsCreated = 0;

  try {
    // Seed base habits
    for (const habitKey of HABIT_KEYS) {
      await db.runAsync(
        `INSERT OR REPLACE INTO local_habits (id, habit_key, label, target_per_week, created_at) VALUES (?, ?, ?, ?, ?)`,
        [
          `seed-habit-${habitKey}`,
          habitKey,
          habitKey.charAt(0).toUpperCase() + habitKey.slice(1),
          5,
          nowIso,
        ],
      );
    }

    // Seed tag dictionary
    const tagIds = new Map<string, string>();
    for (const tagName of TAG_POOL) {
      const tagId = `seed-tag-${tagName}`;
      tagIds.set(tagName, tagId);
      await db.runAsync(
        `INSERT OR REPLACE INTO local_tags (id, name, normalized_name, created_at) VALUES (?, ?, ?, ?)`,
        [tagId, tagName, tagName.toLowerCase(), nowIso],
      );
      tagsCreated++;
    }

    // Seed collections
    const collectionIds: string[] = [];
    for (let cIdx = 0; cIdx < COLLECTION_NAMES.length; cIdx++) {
      const cName = COLLECTION_NAMES[cIdx];
      const cId = `seed-col-${cIdx + 1}`;
      collectionIds.push(cId);
      await db.runAsync(
        `INSERT OR REPLACE INTO local_collections (id, name, normalized_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
        [cId, cName, cName.toLowerCase(), nowIso, nowIso],
      );
      collectionsCreated++;
    }

    const tenMediaDayDate = includeTenMediaDay
      ? format(subDays(baseDate, 1), 'yyyy-MM-dd')
      : null;

    let earliestDate = baseDateStr;
    let latestDate = baseDateStr;

    for (let i = 0; i < entryCount; i++) {
      const entryDate = format(subDays(baseDate, i), 'yyyy-MM-dd');
      if (i === 0) latestDate = entryDate;
      earliestDate = entryDate;

      const memoryId = `seed-mem-${i + 1}`;
      const mood = MOODS[Math.floor(rng() * MOODS.length) % MOODS.length];
      const place = pick(PLACE_POOL, rng);
      const isHighlight = i % 11 === 0 ? 1 : 0;
      const isPinned = i % 47 === 0 ? 1 : 0;
      const topicA = pick(NOTE_TOPICS, rng);
      const topicB = pick(NOTE_TOPICS, rng);
      const title = `Day ${entryCount - i}: ${place.name}`;
      const createdAt = `${entryDate}T19:30:00.000Z`;

      await db.runAsync(
        `INSERT OR REPLACE INTO local_memories (id, owner_id, date, title, mood, place_name, latitude, longitude, is_highlight, is_pinned, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          memoryId,
          'local-seed-user',
          entryDate,
          title,
          mood,
          place.name,
          place.lat,
          place.lng,
          isHighlight,
          isPinned,
          'synced',
          createdAt,
          createdAt,
        ],
      );
      memoriesCreated++;

      // Text item
      const textItemId = `seed-item-text-${i + 1}`;
      const bodyText = `${topicA} ${topicB} Mood was ${mood} at ${place.name}.`;
      await db.runAsync(
        `INSERT OR REPLACE INTO local_memory_items (id, memory_id, item_type, text_content, media_path, latitude, longitude, place_name, duration_sec, size_bytes, mime_type, media_source, external_asset_id, thumbnail_path, sha256, ocr_text, ocr_status, ocr_updated_at, ai_context, pos_x, pos_y, item_meta, order_index, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          textItemId,
          memoryId,
          'text',
          bodyText,
          null,
          null,
          null,
          null,
          null,
          0,
          null,
          'app_folder',
          null,
          null,
          null,
          null,
          'none',
          null,
          null,
          null,
          null,
          null,
          0,
          'synced',
          createdAt,
          createdAt,
        ],
      );
      itemsCreated++;

      const isTenMediaTarget = tenMediaDayDate !== null && entryDate === tenMediaDayDate;

      if (isTenMediaTarget) {
        // 10 media items (6 photos, 2 videos, 2 voice) with canvas positions
        for (let m = 0; m < 10; m++) {
          const itemType = m < 6 ? 'photo' : m < 8 ? 'video' : 'voice';
          const mediaExt = itemType === 'photo' ? 'jpg' : itemType === 'video' ? 'mp4' : 'm4a';
          const folder = itemType === 'photo' ? 'photos' : itemType === 'video' ? 'videos' : 'voice';
          const ocrText = itemType === 'photo' ? OCR_SNIPPETS[m % OCR_SNIPPETS.length] : null;
          const ocrStatus = itemType === 'photo' ? 'done' : 'none';
          const col = m % 3;
          const row = Math.floor(m / 3);
          const posX = 40 + col * 280;
          const posY = 420 + row * 280;

          await db.runAsync(
            `INSERT OR REPLACE INTO local_memory_items (id, memory_id, item_type, text_content, media_path, latitude, longitude, place_name, duration_sec, size_bytes, mime_type, media_source, external_asset_id, thumbnail_path, sha256, ocr_text, ocr_status, ocr_updated_at, ai_context, pos_x, pos_y, item_meta, order_index, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              `seed-item-ten-${m + 1}`,
              memoryId,
              itemType,
              `Benchmark ${itemType} #${m + 1} at ${place.name}`,
              `file:///mock/tapaday_media/${folder}/bench_${m + 1}.${mediaExt}`,
              place.lat,
              place.lng,
              place.name,
              itemType === 'photo' ? null : 18 + m,
              250000 + m * 12000,
              itemType === 'photo' ? 'image/jpeg' : itemType === 'video' ? 'video/mp4' : 'audio/m4a',
              m % 2 === 0 ? 'app_folder' : 'external_gallery',
              m % 2 === 1 ? `ext-asset-bench-${m + 1}` : null,
              itemType === 'video' ? `file:///mock/tapaday_media/thumbs/bench_${m + 1}.jpg` : null,
              null,
              ocrText,
              ocrStatus,
              ocrText ? createdAt : null,
              ocrText ? `${ocrText} (${place.name})` : null,
              posX,
              posY,
              JSON.stringify({ width: 220, height: 220, rotationDeg: (m % 3) - 1 }),
              m + 1,
              'synced',
              createdAt,
              createdAt,
            ],
          );
          itemsCreated++;
        }
      } else {
        // Photo item with OCR (~50% of entries)
        if (i % 2 === 0) {
          const ocrText = OCR_SNIPPETS[i % OCR_SNIPPETS.length];
          await db.runAsync(
            `INSERT OR REPLACE INTO local_memory_items (id, memory_id, item_type, text_content, media_path, latitude, longitude, place_name, duration_sec, size_bytes, mime_type, media_source, external_asset_id, thumbnail_path, sha256, ocr_text, ocr_status, ocr_updated_at, ai_context, pos_x, pos_y, item_meta, order_index, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              `seed-item-photo-${i + 1}`,
              memoryId,
              'photo',
              `Photo at ${place.name}`,
              `file:///mock/tapaday_media/photos/seed_${i + 1}.jpg`,
              place.lat,
              place.lng,
              place.name,
              null,
              320000,
              'image/jpeg',
              i % 4 === 0 ? 'external_gallery' : 'app_folder',
              i % 4 === 0 ? `ext-asset-${i + 1}` : null,
              null,
              null,
              ocrText,
              'done',
              createdAt,
              `${ocrText} | ${place.name} | ${mood}`,
              380,
              448,
              null,
              1,
              'synced',
              createdAt,
              createdAt,
            ],
          );
          itemsCreated++;
        }

        // Occasional voice or video item
        if (i % 5 === 0) {
          const isVideo = i % 10 === 0;
          await db.runAsync(
            `INSERT OR REPLACE INTO local_memory_items (id, memory_id, item_type, text_content, media_path, latitude, longitude, place_name, duration_sec, size_bytes, mime_type, media_source, external_asset_id, thumbnail_path, sha256, ocr_text, ocr_status, ocr_updated_at, ai_context, pos_x, pos_y, item_meta, order_index, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              `seed-item-av-${i + 1}`,
              memoryId,
              isVideo ? 'video' : 'voice',
              isVideo ? `Clip from ${place.name}` : `Voice reflection (${mood})`,
              `file:///mock/tapaday_media/${isVideo ? 'videos' : 'voice'}/seed_${i + 1}.${isVideo ? 'mp4' : 'm4a'}`,
              null,
              null,
              place.name,
              15 + (i % 30),
              180000,
              isVideo ? 'video/mp4' : 'audio/m4a',
              'app_folder',
              null,
              isVideo ? `file:///mock/tapaday_media/thumbs/seed_${i + 1}.jpg` : null,
              null,
              null,
              'none',
              null,
              null,
              40,
              728,
              null,
              2,
              'synced',
              createdAt,
              createdAt,
            ],
          );
          itemsCreated++;
        }
      }

      // Checklist task (~60% of entries)
      if (i % 5 !== 1) {
        const taskTitle = TASK_TITLES[i % TASK_TITLES.length];
        const habitKey = HABIT_KEYS[i % HABIT_KEYS.length];
        const isCompleted = i % 3 !== 0 ? 1 : 0;
        await db.runAsync(
          `INSERT OR REPLACE INTO local_tasks (id, memory_date, title, is_completed, habit_key, order_index, completed_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            `seed-task-${i + 1}`,
            entryDate,
            taskTitle,
            isCompleted,
            habitKey,
            0,
            isCompleted ? createdAt : null,
            createdAt,
            createdAt,
          ],
        );
        tasksCreated++;
      }

      // 2 Tags per entry
      const tagA = TAG_POOL[i % TAG_POOL.length];
      const tagB = TAG_POOL[(i + 5) % TAG_POOL.length];
      for (const tName of [tagA, tagB]) {
        const tId = tagIds.get(tName)!;
        await db.runAsync(
          `INSERT OR REPLACE INTO local_memory_tags (id, memory_id, tag_id, created_at) VALUES (?, ?, ?, ?)`,
          [`seed-mt-${i + 1}-${tName}`, memoryId, tId, createdAt],
        );
        memoryTagsCreated++;
      }

      // Collection membership for highlights
      if (isHighlight) {
        const colId = collectionIds[i % collectionIds.length];
        await db.runAsync(
          `INSERT OR REPLACE INTO local_collection_memories (id, collection_id, memory_id, order_index, created_at) VALUES (?, ?, ?, ?, ?)`,
          [`seed-cm-${i + 1}`, colId, memoryId, i, createdAt],
        );
      }
    }

    if (usedTx) {
      await db.execAsync('COMMIT');
    }

    await rebuildFtsIndex(db);

    return {
      memoriesCreated,
      itemsCreated,
      tasksCreated,
      tagsCreated,
      memoryTagsCreated,
      collectionsCreated,
      tenMediaDayDate,
      earliestDate,
      latestDate,
      elapsedMs: Date.now() - startedAt,
    };
  } catch (err) {
    if (usedTx) {
      try {
        await db.execAsync('ROLLBACK');
      } catch {
        // Ignore rollback failure
      }
    }
    throw err;
  }
}
