import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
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

export interface BespokePhotoPayload {
  id: string;
  memory_id: string;
  caption: string | null;
  dominant_color: string | null;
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
  memories: BespokeMemoryPayload[];
  photos: BespokePhotoPayload[];
}

export type ScrapbookGenerationStage =
  | 'preparing'
  | 'designing'
  | 'rendering'
  | 'ready';

export const DEFAULT_SCRAPBOOK_SERVICE_URL =
  process.env.EXPO_PUBLIC_SCRAPBOOK_SERVICE_URL?.trim() || '';

export const DEFAULT_SCRAPBOOK_SERVICE_TOKEN =
  process.env.EXPO_PUBLIC_SCRAPBOOK_API_TOKEN?.trim() || '';

export async function assembleCollectionScrapbookPayload(
  collectionId: string,
  options: {
    editionSubtitle?: string;
    styleHint?: string;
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

  const [collections, memberIds, allMemories, allItems, sealedIds] = await Promise.all([
    organizationRepository.listCollections(),
    organizationRepository.getMemoryIdsForCollection(collectionId),
    localMemoryRepository.getAllMemories(),
    localMemoryRepository.getAllItems(),
    capsulesRepository.getSealedMemoryIds(),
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

  const memories: BespokeMemoryPayload[] = [];
  const photos: BespokePhotoPayload[] = [];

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

    const photoItems = items.filter((i) => i.item_type === 'photo' && i.media_path);
    for (const p of photoItems) {
      if (photos.length >= maxPhotos) break;
      try {
        const manipulated = await ImageManipulator.manipulateAsync(
          p.media_path!,
          [{ resize: { width: 1024 } }],
          { compress: 0.78, format: ImageManipulator.SaveFormat.JPEG },
        );
        const b64 = await FileSystem.readAsStringAsync(manipulated.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        const cachedColor = await colorCacheRepository
          .getOrComputeColorForItem(p, mem.date, mem.mood ?? null)
          .catch(() => null);

        if (b64) {
          photos.push({
            id: p.id,
            memory_id: mem.id,
            caption: p.text_content,
            dominant_color: cachedColor?.dominant_color ?? null,
            mime_type: 'image/jpeg',
            base64_data: b64,
          });
        }
      } catch {
        // Skip unreadable photo without failing the entire collection
      }
    }
  }

  return {
    payload: {
      collection_id: collectionId,
      collection_name: collectionName,
      edition_subtitle: options.editionSubtitle,
      style_hint: options.styleHint,
      memories,
      photos,
    },
    rawMemories: visibleMemories,
    itemsByMemoryId,
    sealedIds,
  };
}

export async function generateAndShareCollectionScrapbook(
  collectionId: string,
  options: {
    serviceUrl?: string;
    apiToken?: string;
    editionSubtitle?: string;
    styleHint?: string;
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
    });

  if (payload.memories.length === 0) {
    throw new Error('This collection has no unsealed memories yet.');
  }

  const serviceUrl = (options.serviceUrl ?? DEFAULT_SCRAPBOOK_SERVICE_URL).replace(/\/+$/, '');
  const apiToken = options.apiToken ?? DEFAULT_SCRAPBOOK_SERVICE_TOKEN;
  const slug =
    payload.collection_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'collection';

  if (serviceUrl) {
    options.onStage?.('designing');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiToken) {
      headers.Authorization = `Bearer ${apiToken}`;
    }

    const response = await fetch(`${serviceUrl}/v1/scrapbook/generate`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: options.signal,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(
        detail
          ? `Scrapbook service error (${response.status}): ${detail.slice(0, 140)}`
          : `Scrapbook service returned HTTP ${response.status}.`,
      );
    }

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

  // Offline / unconfigured server fallback: generate collection-scoped local A5 PDF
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
