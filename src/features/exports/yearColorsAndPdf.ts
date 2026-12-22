import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Sharing from 'expo-sharing';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import {
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { tidyCanvasItems } from '@/src/features/memories/canvasLayout';
import {
  base64ToUint8Array,
  uint8ArrayToBase64,
} from '@/src/features/backup/zipBackupService';
import { filterOutSealedMemories } from '@/src/features/retention/capsulesRepository';
import {
  buildA5PdfDocument,
  decodePngRgba,
  PdfDrawBox,
  PdfPageSpec,
  PixelCanvas,
  RgbaColor,
} from './pixelAndPdfCodecs';

// --- 5.4 Year in Colors (Local Dominant Color Cache + Poster) ---

export interface CachedPhotoColor {
  item_id: string;
  memory_date: string;
  dominant_color: string; // rgb(r, g, b) or hex string formatted dynamically
  r: number;
  g: number;
  b: number;
  updated_at: string;
}

const MOOD_FALLBACK_RGB: Record<string, [number, number, number]> = {
  happy: [236, 184, 72],
  excited: [224, 92, 134],
  grateful: [122, 179, 138],
  calm: [130, 170, 198],
  default: [218, 210, 196],
};

export function formatRgbHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const hex = [clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
  return String.fromCharCode(35) + hex.toUpperCase();
}

export function extractDominantRgbFromRgba(
  rgba: Uint8Array,
): { r: number; g: number; b: number; hex: string } {
  let vividR = 0;
  let vividG = 0;
  let vividB = 0;
  let vividCount = 0;
  let allR = 0;
  let allG = 0;
  let allB = 0;
  let allCount = 0;

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    allR += r;
    allG += g;
    allB += b;
    allCount++;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max > 30 && min < 235 && max - min >= 18) {
      vividR += r;
      vividG += g;
      vividB += b;
      vividCount++;
    }
  }

  if (vividCount > 0) {
    const r = Math.round(vividR / vividCount);
    const g = Math.round(vividG / vividCount);
    const b = Math.round(vividB / vividCount);
    return { r, g, b, hex: formatRgbHex(r, g, b) };
  }
  if (allCount > 0) {
    const r = Math.round(allR / allCount);
    const g = Math.round(allG / allCount);
    const b = Math.round(allB / allCount);
    return { r, g, b, hex: formatRgbHex(r, g, b) };
  }
  return { r: 208, g: 196, b: 178, hex: formatRgbHex(208, 196, 178) };
}

export async function extractDominantColorFromImageUri(
  uri: string,
): Promise<{ r: number; g: number; b: number; hex: string } | null> {
  try {
    const thumb = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 16, height: 16 } }],
      { format: ImageManipulator.SaveFormat.PNG, base64: true },
    );
    if (!thumb.base64) return null;
    const decoded = decodePngRgba(base64ToUint8Array(thumb.base64));
    if (!decoded) return null;
    return extractDominantRgbFromRgba(decoded.rgba);
  } catch {
    return null;
  }
}

export class ColorCacheRepository {
  constructor(private db: ILocalDb = localDb) {}

  async listColorsForYear(year: number): Promise<CachedPhotoColor[]> {
    const rows = await this.db.getAllAsync<CachedPhotoColor>(
      `SELECT * FROM local_photo_colors`,
    );
    const prefix = `${year}-`;
    return rows.filter((r) => r.memory_date.startsWith(prefix));
  }

  async getOrComputeColorForItem(
    item: LocalMemoryItem,
    memoryDate: string,
    mood: string | null,
  ): Promise<CachedPhotoColor> {
    const existing = await this.db.getFirstAsync<CachedPhotoColor>(
      `SELECT * FROM local_photo_colors WHERE item_id = ?`,
      [item.id],
    );
    if (existing) return existing;

    const extracted = item.media_path
      ? await extractDominantColorFromImageUri(item.media_path)
      : null;
    const fallback = MOOD_FALLBACK_RGB[mood ?? 'default'] ?? MOOD_FALLBACK_RGB.default;
    const r = extracted?.r ?? fallback[0];
    const g = extracted?.g ?? fallback[1];
    const b = extracted?.b ?? fallback[2];
    const row: CachedPhotoColor = {
      item_id: item.id,
      memory_date: memoryDate,
      dominant_color: formatRgbHex(r, g, b),
      r,
      g,
      b,
      updated_at: new Date().toISOString(),
    };
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_photo_colors (item_id, memory_date, dominant_color, r, g, b, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [row.item_id, row.memory_date, row.dominant_color, row.r, row.g, row.b, row.updated_at],
    );
    return row;
  }
}

export const colorCacheRepository = new ColorCacheRepository();

export interface YearColorTile {
  date: string;
  r: number;
  g: number;
  b: number;
  hex: string;
  hasPhoto: boolean;
}

export function buildYearColorGrid(params: {
  year: number;
  memories: LocalMemory[];
  itemsByMemoryId: Map<string, LocalMemoryItem[]>;
  cachedColors: CachedPhotoColor[];
  sealedMemoryIds: Set<string>;
}): YearColorTile[] {
  const colorByDate = new Map<string, CachedPhotoColor>();
  for (const c of params.cachedColors) {
    if (!colorByDate.has(c.memory_date)) colorByDate.set(c.memory_date, c);
  }
  const visible = filterOutSealedMemories(params.memories, params.sealedMemoryIds)
    .filter((m) => m.date.startsWith(`${params.year}-`))
    .sort((a, b) => a.date.localeCompare(b.date));

  return visible.map((m) => {
    const cached = colorByDate.get(m.date);
    const items = params.itemsByMemoryId.get(m.id) ?? [];
    const hasPhoto = items.some((i) => i.item_type === 'photo');
    if (cached) {
      return {
        date: m.date,
        r: cached.r,
        g: cached.g,
        b: cached.b,
        hex: cached.dominant_color,
        hasPhoto,
      };
    }
    const fb = MOOD_FALLBACK_RGB[m.mood ?? 'default'] ?? MOOD_FALLBACK_RGB.default;
    return {
      date: m.date,
      r: fb[0],
      g: fb[1],
      b: fb[2],
      hex: formatRgbHex(fb[0], fb[1], fb[2]),
      hasPhoto,
    };
  });
}

export function renderYearInColorsPosterPng(
  year: number,
  tiles: YearColorTile[],
): Uint8Array {
  const canvas = new PixelCanvas(540, 720, [246, 243, 234, 255]);
  canvas.strokeRect(12, 12, 516, 696, 2, [40, 38, 34, 255]);
  canvas.drawText(32, 34, `TAP A DAY ${year} IN COLORS`, 3, [25, 25, 25, 255]);
  canvas.drawText(32, 66, `${tiles.length} DAYS REMEMBERED`, 2, [95, 90, 82, 255]);

  const cols = 18;
  const cellW = 24;
  const cellH = 24;
  const gap = 3;
  const startX = 30;
  const startY = 104;

  tiles.slice(0, 366).forEach((tile, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const x = startX + col * (cellW + gap);
    const y = startY + row * (cellH + gap);
    if (y + cellH > 685) return;
    const color: RgbaColor = [tile.r, tile.g, tile.b, 255];
    canvas.fillRect(x, y, cellW, cellH, color);
  });

  return canvas.toPngBytes();
}

// --- 5.5 Memory Book PDF (A5 Tidy Page Layout + Year-in-Review Recap) ---

export function buildMemoryBookPdfBytes(params: {
  title: string;
  startDate: string;
  endDate: string;
  memories: LocalMemory[];
  itemsByMemoryId: Map<string, LocalMemoryItem[]>;
  sealedMemoryIds: Set<string>;
}): { pdfBytes: Uint8Array; includedCount: number } {
  const inRange = filterOutSealedMemories(params.memories, params.sealedMemoryIds)
    .filter((m) => m.date >= params.startDate && m.date <= params.endDate)
    .sort((a, b) => a.date.localeCompare(b.date));

  const moodCounts = new Map<string, number>();
  const placeSet = new Set<string>();
  let totalPhotos = 0;

  for (const m of inRange) {
    if (m.mood) moodCounts.set(m.mood, (moodCounts.get(m.mood) ?? 0) + 1);
    if (m.place_name) placeSet.add(m.place_name);
    const items = params.itemsByMemoryId.get(m.id) ?? [];
    totalPhotos += items.filter((i) => i.item_type === 'photo').length;
  }

  const topMoods = Array.from(moodCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([mood, n]) => `${mood} (${n})`)
    .join(', ');

  const pages: PdfPageSpec[] = [
    {
      title: params.title || 'Tap a Day Memory Book',
      subtitle: `Local A5 Edition · ${params.startDate} to ${params.endDate}`,
      lines: [
        'YEAR-IN-REVIEW RECAP',
        `Total remembered pages: ${inRange.length}`,
        `Total photos referenced: ${totalPhotos}`,
        `Distinct places visited: ${placeSet.size}`,
        topMoods ? `Dominant moods: ${topMoods}` : 'Moods: calm & unhurried',
        '',
        'Generated locally on-device in Tap a Day.',
      ],
    },
  ];

  // Limit per-PDF pages reasonably to stay fast and memory-safe on mobile
  for (const m of inRange.slice(0, 60)) {
    const items = params.itemsByMemoryId.get(m.id) ?? [];
    const textLines = items
      .filter((i) => i.item_type === 'text' || i.item_type === 'voice')
      .map((i) => i.text_content || i.transcript_text || '')
      .filter(Boolean);

    const mediaInputs = items
      .filter((i) => i.item_type === 'photo' || i.item_type === 'video' || i.item_type === 'voice')
      .map((i) => ({
        id: i.id,
        kind: (i.item_type === 'video' ? 'video' : i.item_type === 'voice' ? 'voice' : 'photo') as
          | 'photo'
          | 'video'
          | 'voice',
        x: i.pos_x ?? 420,
        y: i.pos_y ?? 42,
      }));
    const tidied = tidyCanvasItems(mediaInputs, 180);
    // Scale 960dp sheet space to 420pt A5 space (x scale ~0.38)
    const boxes: PdfDrawBox[] = tidied.slice(0, 6).map((pos, idx) => {
      const srcItem = items.find((it) => it.id === pos.id);
      return {
        x: Math.min(260, 44 + (idx % 2) * 165),
        y: Math.min(480, 290 + Math.floor(idx / 2) * 86),
        w: 150,
        h: 72,
        label: srcItem?.text_content?.slice(0, 24) || `${pos.kind.toUpperCase()} CLIP`,
      };
    });

    pages.push({
      title: m.title ? `${m.date} · ${m.title}` : m.date,
      subtitle: [m.mood ? `Mood: ${m.mood}` : null, m.place_name ? `Place: ${m.place_name}` : null]
        .filter(Boolean)
        .join(' · '),
      lines: textLines.length > 0 ? textLines : ['(Scrapbook media page)'],
      boxes,
    });
  }

  return {
    pdfBytes: buildA5PdfDocument(pages),
    includedCount: inRange.length,
  };
}

export async function shareBinaryExportFile(
  filename: string,
  bytes: Uint8Array,
  mimeType: string,
  options?: { dialogTitle?: string },
): Promise<string> {
  const dir = FileSystem.cacheDirectory || FileSystem.documentDirectory || 'file:///';
  const uri = `${dir}${filename}`;
  await FileSystem.writeAsStringAsync(uri, uint8ArrayToBase64(bytes), {
    encoding: FileSystem.EncodingType.Base64,
  });
  const canShare = await Sharing.isAvailableAsync().catch(() => false);
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType,
      dialogTitle: options?.dialogTitle ?? 'Share Tap a Day memory',
    });
  }
  return uri;
}
