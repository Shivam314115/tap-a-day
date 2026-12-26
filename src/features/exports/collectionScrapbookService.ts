import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import { organizationRepository } from '@/src/features/organization/organizationRepository';
import {
  localMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import {
  capsulesRepository,
  filterOutSealedMemories,
} from '@/src/features/retention/capsulesRepository';
import { uint8ArrayToBase64 } from '@/src/features/backup/zipBackupService';
import {
  buildMemoryBookPdfBytes,
  colorCacheRepository,
  shareBinaryExportFile,
} from './yearColorsAndPdf';

export type BespokePhotoOrientation = 'portrait' | 'landscape' | 'square';

export interface BespokePhotoPayload {
  id: string;
  memory_id: string;
  caption: string | null;
  dominant_color: string | null;
  width?: number;
  height?: number;
  orientation?: BespokePhotoOrientation;
  mime_type: string;
  base64_data: string;
}

export interface BespokeMemoryPayload {
  id: string;
  date: string;
  title: string | null;
  mood: string | null;
  place_name: string | null;
  tags: string[];
  notes: string[];
  is_highlight: boolean;
}

export interface BespokeScrapbookPayload {
  collection_id: string;
  collection_name: string;
  edition_subtitle?: string;
  style_hint?: string;
  dominant_swatches?: string[];
  print_bleed?: boolean;
  memories: BespokeMemoryPayload[];
  photos: BespokePhotoPayload[];
}

export interface BespokeCoverDraft {
  masthead_top?: string;
  masthead_sub?: string;
  edition_stamp?: string;
  year_badge?: string;
  hero_photo_id?: string;
  callouts?: { label: string; text: string }[];
}

export interface BespokeSpreadDraft {
  kind?: string;
  kicker?: string;
  headline?: string;
  story?: string;
  pull_quote?: string;
  photo_ids?: string[];
  palette_swatches?: string[];
  list_items?: { title: string; meta?: string }[];
}

export interface BespokeArtDirection {
  palette?: Record<string, string>;
  cover?: BespokeCoverDraft;
  focal_points?: Record<string, string>;
  photo_captions?: Record<string, string>;
  spreads: BespokeSpreadDraft[];
}

export interface ScrapbookPlanResult {
  payload: BespokeScrapbookPayload;
  artDirection: BespokeArtDirection;
  engine: string;
  memoryCount: number;
  photoCount: number;
}

export interface ScrapbookVibePreset {
  id: string;
  label: string;
  hint: string;
}

export const SCRAPBOOK_VIBE_PRESETS: readonly ScrapbookVibePreset[] = [
  {
    id: 'indie_vinyl',
    label: 'Indie Vinyl',
    hint: 'Warm indie vinyl liner notes, analog colors, nostalgic italic typography',
  },
  {
    id: 'pixel_zine',
    label: '90s Pixel Zine',
    hint: '90s MS-Paint zine framing, punchy pop yellow and pixelated captions',
  },
  {
    id: 'minimal_editorial',
    label: 'Minimal Editorial',
    hint: 'Minimal gallery editorial with generous cream margins and quiet breathing room',
  },
  {
    id: 'romantic_keepsake',
    label: 'Romantic Keepsake',
    hint: 'Love-letter stationery, striped paper background, locket frames and handwritten notes',
  },
  {
    id: 'travel_field_notes',
    label: 'Travel Field Notes',
    hint: 'Postcard keepsakes, air-mail stamps, film contact sheet and chronological milestones',
  },
];

export type ScrapbookGenerationStage =
  | 'preparing'
  | 'designing'
  | 'rendering'
  | 'ready';

export function computePhotoOrientation(
  width?: number | null,
  height?: number | null,
): BespokePhotoOrientation {
  if (!width || !height || width <= 0 || height <= 0) return 'square';
  const ratio = width / height;
  if (ratio > 1.08) return 'landscape';
  if (ratio < 0.92) return 'portrait';
  return 'square';
}

export function pickTopDominantSwatches(
  colors: (string | null | undefined)[],
  limit = 5,
): string[] {
  const hashPrefix = String.fromCharCode(35);
  const counts = new Map<string, number>();
  for (const raw of colors) {
    const trimmed = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
    if (!trimmed.startsWith(hashPrefix) || (trimmed.length !== 4 && trimmed.length !== 7)) {
      continue;
    }
    const validBody = [...trimmed.slice(1)].every(
      (ch) => (ch >= '0' && ch <= '9') || (ch >= 'A' && ch <= 'F'),
    );
    if (!validBody) continue;
    counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([color]) => color);
}

export const DEFAULT_SCRAPBOOK_SERVICE_URL =
  process.env.EXPO_PUBLIC_SCRAPBOOK_API_URL?.trim() ||
  process.env.EXPO_PUBLIC_SCRAPBOOK_SERVICE_URL?.trim() ||
  '';

export const DEFAULT_SCRAPBOOK_SERVICE_TOKEN =
  process.env.EXPO_PUBLIC_SCRAPBOOK_API_TOKEN?.trim() || '';

export const DEFAULT_SCRAPBOOK_TIMEOUT_MS = 90_000;
const KEY_SCRAPBOOK_DEV_SERVER = 'scrapbook_dev_server_config_v1';

export interface ScrapbookServerConfig {
  useCustomServer: boolean;
  customUrl: string;
  customToken: string;
}

export async function getScrapbookServerConfig(
  db: ILocalDb = localDb,
): Promise<ScrapbookServerConfig> {
  try {
    const row = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM local_app_settings WHERE key = ?`,
      [KEY_SCRAPBOOK_DEV_SERVER],
    );
    if (row?.value) {
      const parsed = JSON.parse(row.value) as Partial<ScrapbookServerConfig>;
      return {
        useCustomServer: Boolean(parsed.useCustomServer),
        customUrl: typeof parsed.customUrl === 'string' ? parsed.customUrl : '',
        customToken: typeof parsed.customToken === 'string' ? parsed.customToken : '',
      };
    }
  } catch {
    // Default config if settings table unavailable
  }
  return { useCustomServer: false, customUrl: '', customToken: '' };
}

export async function saveScrapbookServerConfig(
  config: ScrapbookServerConfig,
  db: ILocalDb = localDb,
): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO local_app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
    [
      KEY_SCRAPBOOK_DEV_SERVER,
      JSON.stringify({
        useCustomServer: Boolean(config.useCustomServer),
        customUrl: config.customUrl.trim(),
        customToken: config.customToken.trim(),
      }),
      new Date().toISOString(),
    ],
  );
}

export async function assembleCollectionScrapbookPayload(
  collectionId: string,
  options: {
    editionSubtitle?: string;
    styleHint?: string;
    printBleed?: boolean;
    maxMemories?: number;
    maxPhotos?: number;
  } = {},
): Promise<{
  payload: BespokeScrapbookPayload;
  rawMemories: LocalMemory[];
  itemsByMemoryId: Map<string, LocalMemoryItem[]>;
  sealedIds: Set<string>;
}> {
  const maxMemories = options.maxMemories ?? 12;
  const maxPhotos = options.maxPhotos ?? 12;

  const [collections, memberIds, allMemories, allItems, sealedIds, cachedColorRows] =
    await Promise.all([
      organizationRepository.listCollections(),
      organizationRepository.getMemoryIdsForCollection(collectionId),
      localMemoryRepository.getAllMemories(),
      localMemoryRepository.getAllItems(),
      capsulesRepository.getSealedMemoryIds(),
      localDb
        .getAllAsync<{ item_id: string; dominant_color: string }>(
          `SELECT item_id, dominant_color FROM local_photo_colors`,
        )
        .catch(() => [] as { item_id: string; dominant_color: string }[]),
    ]);

  const collection = collections.find((c) => c.id === collectionId);
  const collectionName = collection?.name || 'Collection Magazine';
  const memberSet = new Set(memberIds);

  const visibleMemories = filterOutSealedMemories(
    allMemories.filter((m) => memberSet.has(m.id)),
    sealedIds,
  )
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, maxMemories);

  const itemsByMemoryId = new Map<string, LocalMemoryItem[]>();
  for (const it of allItems) {
    const arr = itemsByMemoryId.get(it.memory_id);
    if (arr) arr.push(it);
    else itemsByMemoryId.set(it.memory_id, [it]);
  }

  const cachedColorByItemId = new Map<string, string>();
  for (const row of cachedColorRows) {
    if (row.item_id && row.dominant_color) {
      cachedColorByItemId.set(row.item_id, row.dominant_color);
    }
  }

  const memories: BespokeMemoryPayload[] = [];
  const photos: BespokePhotoPayload[] = [];
  const collectionColorCandidates: (string | null | undefined)[] = [];

  for (const mem of visibleMemories) {
    const tags = await organizationRepository.getTagsForMemory(mem.id).catch(() => []);
    const items = itemsByMemoryId.get(mem.id) ?? [];
    const notes = items
      .filter((i) => i.item_type === 'text' || i.item_type === 'voice')
      .map((i) => (i.text_content || i.transcript_text || '').trim())
      .filter(Boolean);

    memories.push({
      id: mem.id,
      date: mem.date,
      title: mem.title,
      mood: mem.mood,
      place_name: mem.place_name ?? null,
      tags,
      notes,
      is_highlight: mem.is_highlight,
    });

    const photoItems = items.filter((i) => i.item_type === 'photo');
    for (const p of photoItems) {
      const dbColor = cachedColorByItemId.get(p.id);
      if (dbColor) collectionColorCandidates.push(dbColor);
      if (!p.media_path || photos.length >= maxPhotos) continue;
      try {
        const manipulated = await ImageManipulator.manipulateAsync(
          p.media_path,
          [{ resize: { width: 1024 } }],
          { compress: 0.78, format: ImageManipulator.SaveFormat.JPEG },
        );
        const b64 = await FileSystem.readAsStringAsync(manipulated.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const cachedColor = await colorCacheRepository
          .getOrComputeColorForItem(p, mem.date, mem.mood ?? null)
          .catch(() => null);
        if (cachedColor?.dominant_color) {
          collectionColorCandidates.push(cachedColor.dominant_color);
        }

        if (b64) {
          photos.push({
            id: p.id,
            memory_id: mem.id,
            caption: p.text_content,
            dominant_color: cachedColor?.dominant_color ?? dbColor ?? null,
            width: manipulated.width,
            height: manipulated.height,
            orientation: computePhotoOrientation(manipulated.width, manipulated.height),
            mime_type: 'image/jpeg',
            base64_data: b64,
          });
        }
      } catch {
        // Skip unreadable photo without failing the entire collection
      }
    }
  }

  const dominantSwatches = pickTopDominantSwatches(collectionColorCandidates, 5);

  return {
    payload: {
      collection_id: collectionId,
      collection_name: collectionName,
      edition_subtitle: options.editionSubtitle,
      style_hint: options.styleHint,
      dominant_swatches: dominantSwatches,
      print_bleed: Boolean(options.printBleed),
      memories,
      photos,
    },
    rawMemories: visibleMemories,
    itemsByMemoryId,
    sealedIds,
  };
}

export async function resolveScrapbookEndpoint(options: {
  serviceUrl?: string;
  apiToken?: string;
} = {}): Promise<{ serviceUrl: string; apiToken: string }> {
  const devConfig = options.serviceUrl === undefined ? await getScrapbookServerConfig() : null;
  const rawUrl =
    options.serviceUrl !== undefined
      ? options.serviceUrl
      : devConfig?.useCustomServer && devConfig.customUrl.trim()
        ? devConfig.customUrl
        : DEFAULT_SCRAPBOOK_SERVICE_URL;
  const serviceUrl = rawUrl.trim().replace(/\/+$/, '');
  const apiToken =
    options.apiToken ??
    (devConfig?.useCustomServer && devConfig.customToken.trim()
      ? devConfig.customToken.trim()
      : DEFAULT_SCRAPBOOK_SERVICE_TOKEN);
  return { serviceUrl, apiToken };
}

function buildCollectionSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'collection'
  );
}

async function postToScrapbookService(
  endpointUrl: string,
  bodyObj: unknown,
  apiToken: string,
  options: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiToken) {
    headers.Authorization = `Bearer ${apiToken}`;
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_SCRAPBOOK_TIMEOUT_MS;
  const timeoutController = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => timeoutController.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      timeoutController.abort();
    } else {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, timeoutMs);

  let response: Response;
  try {
    response = await fetch(endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyObj),
      signal: timeoutController.signal,
    });
  } catch (err: any) {
    if (timedOut) {
      throw new Error('Magazine generation timed out. Please check your connection and retry.');
    }
    if (options.signal?.aborted) {
      throw err;
    }
    throw new Error(
      err?.message
        ? `Could not reach scrapbook service: ${err.message}`
        : 'Could not reach scrapbook service. Please try again.',
    );
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(
      detail
        ? `Scrapbook service error (${response.status}): ${detail.slice(0, 140)}`
        : `Scrapbook service returned HTTP ${response.status}.`,
    );
  }

  return response;
}

export async function planCollectionScrapbook(
  collectionId: string,
  options: {
    serviceUrl?: string;
    apiToken?: string;
    editionSubtitle?: string;
    styleHint?: string;
    printBleed?: boolean;
    timeoutMs?: number;
    signal?: AbortSignal;
    onStage?: (stage: ScrapbookGenerationStage) => void;
  } = {},
): Promise<ScrapbookPlanResult> {
  options.onStage?.('preparing');
  const { payload } = await assembleCollectionScrapbookPayload(collectionId, {
    editionSubtitle: options.editionSubtitle,
    styleHint: options.styleHint,
    printBleed: options.printBleed,
  });

  if (payload.memories.length === 0) {
    throw new Error('This collection has no unsealed memories yet.');
  }

  const { serviceUrl, apiToken } = await resolveScrapbookEndpoint(options);
  if (!serviceUrl) {
    throw new Error(
      'Bespoke Magazine service is currently unavailable. Try again later, or use Export Studio for offline A5 Memory Book PDFs.',
    );
  }

  options.onStage?.('designing');
  const response = await postToScrapbookService(
    `${serviceUrl}/v1/scrapbook/plan`,
    payload,
    apiToken,
    { timeoutMs: options.timeoutMs, signal: options.signal },
  );
  const data = (await response.json()) as {
    engine?: string;
    art_direction?: BespokeArtDirection;
  };
  if (!data?.art_direction || !Array.isArray(data.art_direction.spreads)) {
    throw new Error('Scrapbook service returned an invalid art direction draft.');
  }

  return {
    payload,
    artDirection: data.art_direction,
    engine: data.engine || 'frontier',
    memoryCount: payload.memories.length,
    photoCount: payload.photos.length,
  };
}

export async function renderCollectionScrapbook(
  payload: BespokeScrapbookPayload,
  artDirection: BespokeArtDirection,
  options: {
    serviceUrl?: string;
    apiToken?: string;
    printBleed?: boolean;
    timeoutMs?: number;
    signal?: AbortSignal;
    onStage?: (stage: ScrapbookGenerationStage) => void;
  } = {},
): Promise<{
  uri: string;
  engine: 'cloud_frontier';
  memoryCount: number;
  photoCount: number;
}> {
  const { serviceUrl, apiToken } = await resolveScrapbookEndpoint(options);
  if (!serviceUrl) {
    throw new Error(
      'Bespoke Magazine service is currently unavailable. Try again later, or use Export Studio for offline A5 Memory Book PDFs.',
    );
  }

  options.onStage?.('rendering');
  const finalPayload = {
    ...payload,
    print_bleed: options.printBleed ?? payload.print_bleed ?? false,
    art_direction: artDirection,
  };
  const response = await postToScrapbookService(
    `${serviceUrl}/v1/scrapbook/render`,
    finalPayload,
    apiToken,
    { timeoutMs: options.timeoutMs, signal: options.signal },
  );

  const buffer = await response.arrayBuffer();
  const pdfBytes = new Uint8Array(buffer);
  if (pdfBytes.length === 0) {
    throw new Error('Scrapbook service returned an empty PDF.');
  }

  const slug = buildCollectionSlug(payload.collection_name);
  const uri = await shareBinaryExportFile(
    `${slug}_bespoke_magazine.pdf`,
    pdfBytes,
    'application/pdf',
  );
  options.onStage?.('ready');
  return {
    uri,
    engine: 'cloud_frontier',
    memoryCount: payload.memories.length,
    photoCount: payload.photos.length,
  };
}

export async function generateAndShareScrapbookFromPayload(
  payload: BespokeScrapbookPayload,
  options: {
    serviceUrl?: string;
    apiToken?: string;
    timeoutMs?: number;
    signal?: AbortSignal;
    onStage?: (stage: ScrapbookGenerationStage) => void;
  } = {},
): Promise<{
  uri: string;
  engine: 'cloud_frontier';
  memoryCount: number;
  photoCount: number;
}> {
  const { serviceUrl, apiToken } = await resolveScrapbookEndpoint(options);
  if (!serviceUrl) {
    throw new Error(
      'Bespoke Magazine service is currently unavailable. Try again later, or use Export Studio for offline A5 Memory Book PDFs.',
    );
  }
  const slug = buildCollectionSlug(payload.collection_name);

  options.onStage?.('designing');
  const response = await postToScrapbookService(
    `${serviceUrl}/v1/scrapbook/generate`,
    payload,
    apiToken,
    { timeoutMs: options.timeoutMs, signal: options.signal },
  );

  options.onStage?.('rendering');
  const buffer = await response.arrayBuffer();
  const pdfBytes = new Uint8Array(buffer);
  if (pdfBytes.length === 0) {
    throw new Error('Scrapbook service returned an empty PDF.');
  }

  const uri = await shareBinaryExportFile(
    `${slug}_bespoke_magazine.pdf`,
    pdfBytes,
    'application/pdf',
  );
  options.onStage?.('ready');
  return {
    uri,
    engine: 'cloud_frontier',
    memoryCount: payload.memories.length,
    photoCount: payload.photos.length,
  };
}

export async function generateAndShareCollectionScrapbook(
  collectionId: string,
  options: {
    serviceUrl?: string;
    apiToken?: string;
    editionSubtitle?: string;
    styleHint?: string;
    printBleed?: boolean;
    timeoutMs?: number;
    allowLocalFallback?: boolean;
    signal?: AbortSignal;
    onStage?: (stage: ScrapbookGenerationStage) => void;
  } = {},
): Promise<{
  uri: string;
  engine: 'cloud_frontier' | 'local_fallback';
  memoryCount: number;
  photoCount: number;
}> {
  options.onStage?.('preparing');
  const { payload, rawMemories, itemsByMemoryId, sealedIds } =
    await assembleCollectionScrapbookPayload(collectionId, {
      editionSubtitle: options.editionSubtitle,
      styleHint: options.styleHint,
      printBleed: options.printBleed,
    });

  if (payload.memories.length === 0) {
    throw new Error('This collection has no unsealed memories yet.');
  }

  const { serviceUrl } = await resolveScrapbookEndpoint(options);
  const slug = buildCollectionSlug(payload.collection_name);

  if (serviceUrl) {
    return await generateAndShareScrapbookFromPayload(payload, options);
  }

  if (!options.allowLocalFallback) {
    throw new Error(
      'Bespoke Magazine service is currently unavailable. Try again later, or use Export Studio for offline A5 Memory Book PDFs.',
    );
  }

  // Explicit opt-in offline fallback: generate collection-scoped local A5 PDF
  options.onStage?.('rendering');
  const startDate = rawMemories[0].date;
  const endDate = rawMemories[rawMemories.length - 1].date;
  const { pdfBytes } = buildMemoryBookPdfBytes({
    title: payload.collection_name,
    startDate,
    endDate,
    memories: rawMemories,
    itemsByMemoryId,
    sealedMemoryIds: sealedIds,
  });

  const uri = await shareBinaryExportFile(
    `${slug}_local_book.pdf`,
    pdfBytes,
    'application/pdf',
  );
  options.onStage?.('ready');
  return {
    uri,
    engine: 'local_fallback',
    memoryCount: payload.memories.length,
    photoCount: payload.photos.length,
  };
}

export function estimatePayloadSizeKb(payload: BespokeScrapbookPayload): number {
  const bytes = payload.photos.reduce((acc, p) => acc + Math.ceil((p.base64_data.length * 3) / 4), 0);
  return Math.max(1, Math.round(bytes / 1024));
}

export function encodeBytesForPreview(bytes: Uint8Array): string {
  return uint8ArrayToBase64(bytes);
}
