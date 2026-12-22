import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import {
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { LocalTask } from '@/src/features/tasks/taskRepository';
import {
  EntitlementTier,
  getActiveEntitlementTier,
} from '@/src/config/features';
import { uint8ArrayToBase64 } from '@/src/features/backup/zipBackupService';
import { PixelCanvas } from './pixelAndPdfCodecs';

export function hasWatermarkFreeEntitlement(
  tier: EntitlementTier = getActiveEntitlementTier(),
): boolean {
  return tier === 'plus' || tier === 'lifetime_local';
}

// --- 5.1 Page Cards (9:16 + optional text blur + Plus watermark control) ---

export interface PageCardSpec {
  aspectRatio: '9:16';
  date: string;
  title: string;
  bodyPreview: string;
  isTextBlurred: boolean;
  showWatermark: boolean;
  watermarkText: string;
  photoCount: number;
  moodLabel: string;
}

export function buildPageCardSpec(params: {
  memory: LocalMemory;
  items: LocalMemoryItem[];
  blurText: boolean;
  hideWatermark?: boolean;
  hasPlusEntitlement?: boolean;
}): PageCardSpec {
  const canRemoveWatermark =
    params.hasPlusEntitlement ?? hasWatermarkFreeEntitlement();
  const wantsHidden = params.hideWatermark ?? canRemoveWatermark;
  const showWatermark = !(wantsHidden && canRemoveWatermark);

  const rawBody = params.items
    .filter((i) => i.item_type === 'text' || i.item_type === 'voice')
    .map((i) => i.text_content || i.transcript_text || '')
    .join(' ')
    .trim();

  const bodyPreview = params.blurText
    ? 'Private journal lines softly blurred before sharing.'
    : rawBody.slice(0, 180) || 'Captured in Tap a Day.';

  return {
    aspectRatio: '9:16',
    date: params.memory.date,
    title: params.memory.title || params.memory.date,
    bodyPreview,
    isTextBlurred: params.blurText,
    showWatermark,
    watermarkText: 'Tap a Day',
    photoCount: params.items.filter((i) => i.item_type === 'photo').length,
    moodLabel: params.memory.mood ? params.memory.mood.toUpperCase() : 'QUIET',
  };
}

export function renderPageCardPngBytes(spec: PageCardSpec): Uint8Array {
  // 9:16 aspect ratio raster card (360 x 640 PNG)
  const canvas = new PixelCanvas(360, 640, [250, 248, 242, 255]);
  canvas.fillRect(0, 0, 360, 72, [200, 30, 100, 255]);
  canvas.drawText(20, 24, spec.date, 3, [255, 255, 255, 255]);
  canvas.drawText(20, 92, spec.title.slice(0, 22), 2, [25, 25, 25, 255]);
  canvas.drawText(20, 122, `MOOD: ${spec.moodLabel}`, 2, [112, 76, 176, 255]);
  canvas.drawText(20, 148, `PHOTOS: ${spec.photoCount}`, 2, [94, 91, 84, 255]);

  if (spec.isTextBlurred) {
    for (let row = 0; row < 5; row++) {
      canvas.fillRect(20, 200 + row * 28, 300 - (row % 2) * 50, 14, [215, 210, 200, 255]);
    }
    canvas.drawText(20, 360, 'TEXT BLURRED FOR PRIVACY', 2, [120, 114, 104, 255]);
  } else {
    const words = spec.bodyPreview.split(/\s+/);
    let line = '';
    let y = 200;
    for (const w of words) {
      if ((line + ' ' + w).trim().length > 26) {
        canvas.drawText(20, y, line.trim(), 2, [35, 35, 35, 255]);
        y += 24;
        line = w;
        if (y > 520) break;
      } else {
        line = `${line} ${w}`;
      }
    }
    if (line.trim() && y <= 520) {
      canvas.drawText(20, y, line.trim(), 2, [35, 35, 35, 255]);
    }
  }

  if (spec.showWatermark) {
    canvas.drawText(20, 602, spec.watermarkText.toUpperCase(), 2, [130, 124, 116, 255]);
  }
  canvas.strokeRect(8, 8, 344, 624, 2, [25, 25, 25, 255]);
  return canvas.toPngBytes();
}

// --- 5.2 Photo Dump Composer (<= 10 captioned slides) ---

export const MAX_PHOTO_DUMP_SLIDES = 10;

export interface PhotoDumpSlide {
  itemId: string;
  uri: string;
  caption: string;
  date: string;
  slideNumber: number;
}

export function buildPhotoDumpSlides(
  photos: { itemId: string; uri: string; caption?: string | null; date: string }[],
): PhotoDumpSlide[] {
  return photos.slice(0, MAX_PHOTO_DUMP_SLIDES).map((p, idx) => ({
    itemId: p.itemId,
    uri: p.uri,
    caption: p.caption?.trim() || '',
    date: p.date,
    slideNumber: idx + 1,
  }));
}

export function renderPhotoDumpSlidePngBytes(
  slide: PhotoDumpSlide,
  totalSlides: number,
): Uint8Array {
  const canvas = new PixelCanvas(540, 675, [253, 252, 248, 255]);
  canvas.strokeRect(16, 16, 508, 643, 2, [30, 30, 30, 255]);
  canvas.fillRect(36, 36, 468, 490, [234, 231, 220, 255]);
  canvas.drawText(52, 260, `SLIDE ${slide.slideNumber} OF ${totalSlides}`, 3, [94, 91, 84, 255]);
  canvas.drawText(36, 552, slide.date, 2, [200, 30, 100, 255]);
  if (slide.caption) {
    canvas.drawText(36, 586, slide.caption.slice(0, 36), 2, [25, 25, 25, 255]);
  }
  return canvas.toPngBytes();
}

export async function savePngBytesToGallery(
  filename: string,
  pngBytes: Uint8Array,
): Promise<{ saved: boolean; uri?: string; error?: string }> {
  try {
    const perm = await MediaLibrary.requestPermissionsAsync();
    if (!perm.granted) {
      return { saved: false, error: 'Media library permission is required to save to gallery.' };
    }
    const dir = FileSystem.cacheDirectory || FileSystem.documentDirectory || 'file:///';
    const path = `${dir}${filename}`;
    await FileSystem.writeAsStringAsync(path, uint8ArrayToBase64(pngBytes), {
      encoding: FileSystem.EncodingType.Base64,
    });
    await MediaLibrary.saveToLibraryAsync(path);
    return { saved: true, uri: path };
  } catch {
    return { saved: false, error: 'Could not save image to device gallery.' };
  }
}

// --- 5.3 Receipt Day Template ---

export interface ReceiptDayDocument {
  date: string;
  header: string;
  lines: { left: string; right: string }[];
  footer: string;
  showWatermark: boolean;
  watermarkText: string;
}

export function buildReceiptDayDocument(params: {
  memory: LocalMemory;
  items: LocalMemoryItem[];
  tasks: LocalTask[];
  tags: string[];
  hideWatermark?: boolean;
  hasPlusEntitlement?: boolean;
}): ReceiptDayDocument {
  const canRemoveWatermark =
    params.hasPlusEntitlement ?? hasWatermarkFreeEntitlement();
  const wantsHidden = params.hideWatermark ?? canRemoveWatermark;
  const showWatermark = !(wantsHidden && canRemoveWatermark);

  const wordsCount = params.items
    .filter((i) => i.item_type === 'text' || i.item_type === 'voice')
    .map((i) => i.text_content || i.transcript_text || '')
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const photoCount = params.items.filter((i) => i.item_type === 'photo').length;
  const voiceCount = params.items.filter((i) => i.item_type === 'voice').length;
  const completedTasks = params.tasks.filter((t) => t.is_completed).length;

  const lines: { left: string; right: string }[] = [
    { left: 'DATE', right: params.memory.date },
    { left: 'MOOD', right: (params.memory.mood || 'unmarked').toUpperCase() },
    { left: 'WORDS WRITTEN', right: String(wordsCount) },
    { left: 'PHOTOS', right: String(photoCount) },
    { left: 'VOICE CLIPS', right: String(voiceCount) },
    { left: 'CHECKLIST', right: `${completedTasks}/${params.tasks.length}` },
  ];

  if (params.memory.place_name) {
    lines.push({ left: 'LOCATION', right: params.memory.place_name.slice(0, 18) });
  }
  if (params.tags.length > 0) {
    lines.push({ left: 'TAGS', right: params.tags.slice(0, 3).map((t) => `#${t}`).join(' ') });
  }

  return {
    date: params.memory.date,
    header: 'TAP A DAY · MEMORY RECEIPT',
    lines,
    footer: `TOTAL ITEMS SERVED: ${params.items.length + params.tasks.length}`,
    showWatermark,
    watermarkText: 'Tap a Day',
  };
}

export function renderReceiptDayPngBytes(doc: ReceiptDayDocument): Uint8Array {
  const canvas = new PixelCanvas(420, 620, [252, 251, 248, 255]);
  canvas.strokeRect(18, 18, 384, 584, 2, [40, 40, 40, 255]);
  canvas.drawText(36, 44, doc.header, 2, [25, 25, 25, 255]);
  canvas.fillRect(34, 72, 352, 2, [140, 136, 128, 255]);

  let y = 98;
  for (const row of doc.lines) {
    canvas.drawText(36, y, `${row.left}: ${row.right}`, 2, [40, 40, 40, 255]);
    y += 34;
  }

  canvas.fillRect(34, y + 12, 352, 2, [140, 136, 128, 255]);
  canvas.drawText(36, y + 36, doc.footer, 2, [200, 30, 100, 255]);
  if (doc.showWatermark) {
    canvas.drawText(36, 582, doc.watermarkText.toUpperCase(), 2, [130, 124, 116, 255]);
  }
  return canvas.toPngBytes();
}
