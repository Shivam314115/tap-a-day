import { NativeModules, Platform } from 'react-native';
import * as MediaLibrary from 'expo-media-library/legacy';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import { crypto } from '@/src/platform/crypto';
import { LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { ocrEngine } from '@/src/platform/ocr';
import { localMediaManager } from '@/src/features/media/localMediaManager';

export type InboxSourceKind = 'share_sheet' | 'screenshot';
export type InboxContentType = 'text' | 'url' | 'image';
export type UrlProviderKind = 'spotify' | 'pinterest' | 'instagram' | 'maps' | 'link';

export interface LocalInboxItem {
  id: string;
  source_kind: InboxSourceKind;
  content_type: InboxContentType;
  raw_text: string | null;
  url: string | null;
  url_host: string | null;
  url_provider: UrlProviderKind | null;
  user_title: string | null;
  media_path: string | null;
  ocr_text: string | null;
  status: 'pending' | 'filed' | 'discarded';
  filed_date: string | null;
  created_at: string;
}

export interface DetectedUrlInfo {
  isUrl: boolean;
  url: string | null;
  host: string | null;
  provider: UrlProviderKind | null;
  label: string;
  icon: string;
}

/**
 * Pure URL pattern detector with ZERO network calls or link-preview scraping.
 */
export function detectSharedUrlPattern(input: string): DetectedUrlInfo {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
  if (!urlMatch) {
    return { isUrl: false, url: null, host: null, provider: null, label: 'Note', icon: 'document-text-outline' };
  }

  const candidateUrl = urlMatch[0];
  let host = '';
  try {
    const parsed = new URL(candidateUrl);
    host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    const hostFallback = candidateUrl.match(/^https?:\/\/([^/:?#]+)/i);
    host = (hostFallback?.[1] ?? '').toLowerCase().replace(/^www\./, '');
  }

  if (!host) {
    return { isUrl: false, url: null, host: null, provider: null, label: 'Note', icon: 'document-text-outline' };
  }

  if (host === 'open.spotify.com' || host.endsWith('.spotify.com') || host === 'spotify.link') {
    return { isUrl: true, url: candidateUrl, host, provider: 'spotify', label: 'Spotify', icon: 'musical-notes-outline' };
  }
  if (host.includes('pinterest.') || host === 'pin.it') {
    return { isUrl: true, url: candidateUrl, host, provider: 'pinterest', label: 'Pinterest', icon: 'bookmark-outline' };
  }
  if (host === 'instagram.com' || host.endsWith('.instagram.com') || host === 'instagr.am') {
    return { isUrl: true, url: candidateUrl, host, provider: 'instagram', label: 'Instagram', icon: 'camera-outline' };
  }
  if (
    host === 'maps.app.goo.gl' ||
    host === 'maps.google.com' ||
    host === 'maps.apple.com' ||
    ((host.startsWith('google.') || host.endsWith('.google.com')) &&
      candidateUrl.toLowerCase().includes('/maps'))
  ) {
    return { isUrl: true, url: candidateUrl, host, provider: 'maps', label: 'Maps Pin', icon: 'map-outline' };
  }

  return { isUrl: true, url: candidateUrl, host, provider: 'link', label: host, icon: 'link-outline' };
}

export async function consumePendingNativeShareIntent(): Promise<{
  text?: string;
  imageUri?: string;
} | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const shareMod = (
      NativeModules as Record<
        string,
        { consumePendingShare?: () => Promise<{ text?: string; imageUri?: string } | null> }
      >
    )?.TapADayShareModule;
    if (!shareMod?.consumePendingShare) return null;
    return await shareMod.consumePendingShare();
  } catch {
    return null;
  }
}

export class InboxRepository {
  constructor(private db: ILocalDb = localDb) {}

  async listPendingItems(): Promise<LocalInboxItem[]> {
    const rows = await this.db.getAllAsync<LocalInboxItem>(
      `SELECT * FROM local_inbox_items WHERE status = ? ORDER BY created_at DESC`,
      ['pending'],
    );
    return rows;
  }

  async enqueueSharedTextOrUrl(rawInput: string, sourceKind: InboxSourceKind = 'share_sheet'): Promise<LocalInboxItem | null> {
    const cleaned = rawInput.trim();
    if (!cleaned) return null;
    const urlInfo = detectSharedUrlPattern(cleaned);
    const item: LocalInboxItem = {
      id: crypto.generateUUID(),
      source_kind: sourceKind,
      content_type: urlInfo.isUrl ? 'url' : 'text',
      raw_text: cleaned,
      url: urlInfo.url,
      url_host: urlInfo.host,
      url_provider: urlInfo.provider,
      user_title: urlInfo.isUrl ? urlInfo.label : null,
      media_path: null,
      ocr_text: null,
      status: 'pending',
      filed_date: null,
      created_at: new Date().toISOString(),
    };
    await this.insertItem(item);
    return item;
  }

  async enqueueImageItem(params: {
    uri: string;
    sourceKind: InboxSourceKind;
    ocrText?: string | null;
    title?: string | null;
  }): Promise<LocalInboxItem> {
    const existing = await this.db.getAllAsync<LocalInboxItem>(
      `SELECT * FROM local_inbox_items WHERE status = ?`,
      ['pending'],
    );
    const duplicate = existing.find((e) => e.media_path === params.uri);
    if (duplicate) return duplicate;

    const item: LocalInboxItem = {
      id: crypto.generateUUID(),
      source_kind: params.sourceKind,
      content_type: 'image',
      raw_text: null,
      url: null,
      url_host: null,
      url_provider: null,
      user_title: params.title?.trim() || null,
      media_path: params.uri,
      ocr_text: params.ocrText ?? null,
      status: 'pending',
      filed_date: null,
      created_at: new Date().toISOString(),
    };
    await this.insertItem(item);
    return item;
  }

  private async insertItem(item: LocalInboxItem): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_inbox_items (id, source_kind, content_type, raw_text, url, url_host, url_provider, user_title, media_path, ocr_text, status, filed_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.source_kind,
        item.content_type,
        item.raw_text,
        item.url,
        item.url_host,
        item.url_provider,
        item.user_title,
        item.media_path,
        item.ocr_text,
        item.status,
        item.filed_date,
        item.created_at,
      ],
    );
  }

  async updateUserTitle(id: string, userTitle: string): Promise<void> {
    await this.db.runAsync(
      `UPDATE local_inbox_items SET user_title = ? WHERE id = ?`,
      [userTitle.trim() || null, id],
    );
  }

  async discardItem(id: string): Promise<void> {
    await this.db.runAsync(
      `UPDATE local_inbox_items SET status = ? WHERE id = ?`,
      ['discarded', id],
    );
  }

  async fileItemToDate(id: string, targetDate: string): Promise<string | null> {
    const row = await this.db.getFirstAsync<LocalInboxItem>(
      `SELECT * FROM local_inbox_items WHERE id = ?`,
      [id],
    );
    if (!row) return null;

    const memRepo = new LocalMemoryRepository(this.db);
    const now = new Date().toISOString();
    let mem = await memRepo.getMemoryByDate(targetDate);
    if (!mem) {
      mem = {
        id: crypto.generateUUID(),
        owner_id: 'local-user',
        date: targetDate,
        title: row.user_title || null,
        mood: null,
        is_highlight: false,
        sync_status: 'synced',
        created_at: now,
        updated_at: now,
      };
      await memRepo.saveMemory(mem);
    }

    const existingItems = await memRepo.getItemsByMemoryId(mem.id);
    const orderIdx = existingItems.length;

    if (row.content_type === 'image' && row.media_path) {
      const savedDesc = await localMediaManager
        .saveCapturedPhoto(row.media_path)
        .catch(() => null);
      const savedPath = savedDesc?.uri || row.media_path;
      await memRepo.saveItem({
        id: crypto.generateUUID(),
        memory_id: mem.id,
        item_type: 'photo',
        text_content: row.user_title || (row.source_kind === 'screenshot' ? 'Screenshot clip' : 'Shared image'),
        media_path: savedPath,
        ocr_text: row.ocr_text,
        ocr_status: row.ocr_text ? 'done' : 'none',
        ocr_updated_at: row.ocr_text ? now : null,
        latitude: null,
        longitude: null,
        place_name: null,
        media_source: 'app_folder',
        order_index: orderIdx,
        sync_status: 'synced',
        created_at: now,
        updated_at: now,
      });
    } else {
      const textLine =
        row.content_type === 'url' && row.url
          ? `${row.user_title ? `${row.user_title} (${row.url_host})` : row.url_host}\n${row.url}`
          : row.raw_text || row.user_title || '';
      await memRepo.saveItem({
        id: crypto.generateUUID(),
        memory_id: mem.id,
        item_type: 'text',
        text_content: textLine,
        media_path: null,
        latitude: null,
        longitude: null,
        place_name: null,
        order_index: orderIdx,
        sync_status: 'synced',
        created_at: now,
        updated_at: now,
      });
    }

    await this.db.runAsync(
      `UPDATE local_inbox_items SET status = ?, filed_date = ? WHERE id = ?`,
      ['filed', targetDate, id],
    );

    return mem.id;
  }
}

export const inboxRepository = new InboxRepository();

export function isLikelyScreenshotFilename(filename: string | undefined | null): boolean {
  if (!filename) return false;
  return /screenshot|screen_shot|screen-shot|capture/i.test(filename);
}

/**
 * 4.2 Screenshot inbox: lists screenshots taken in the last 24h, runs local OCR, and stores
 * pending inbox items without auto-filing into any journal day.
 */
export async function scanRecentScreenshotsIntoInbox(
  repo: InboxRepository = inboxRepository,
  nowMs: number = Date.now(),
): Promise<{ permissionGranted: boolean; addedCount: number }> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return { permissionGranted: false, addedCount: 0 };
  }
  try {
    const perm = await MediaLibrary.requestPermissionsAsync();
    if (!perm.granted) {
      return { permissionGranted: false, addedCount: 0 };
    }
    const createdAfter = nowMs - 24 * 60 * 60 * 1000;
    const assets = await MediaLibrary.getAssetsAsync({
      mediaType: 'photo',
      createdAfter,
      createdBefore: nowMs,
      first: 25,
      sortBy: [['creationTime', false]],
    });

    const screenshots = assets.assets.filter((a) => isLikelyScreenshotFilename(a.filename));
    let addedCount = 0;
    for (const shot of screenshots.slice(0, 10)) {
      let ocrText: string | null = null;
      try {
        const res = await ocrEngine.recognizeTextAsync(shot.uri);
        if (res.available && res.text.trim()) {
          ocrText = res.text.trim();
        }
      } catch {
        // OCR optional
      }
      await repo.enqueueImageItem({
        uri: shot.uri,
        sourceKind: 'screenshot',
        ocrText,
        title: shot.filename || 'Screenshot',
      });
      addedCount++;
    }
    return { permissionGranted: true, addedCount };
  } catch {
    return { permissionGranted: false, addedCount: 0 };
  }
}
