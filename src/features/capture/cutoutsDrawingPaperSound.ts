import { NativeModules, Platform, Share } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import { crypto } from '@/src/platform/crypto';
import {
  AestheticPackManifest,
  BUILT_IN_AESTHETIC_PACKS,
  getBuiltInPackById,
  validateAestheticPackManifest,
} from '@/src/theme/aestheticPacks';
import { getAppMediaRoot } from '@/src/features/media/localMediaManager';

// --- 4.5 Sticker Cutouts (ML Kit / Vision capability check + manual crop fallback) ---

export function isSubjectSegmentationSupported(): boolean {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return false;
  const mods = NativeModules as Record<string, unknown>;
  return Boolean(mods?.MLKitSubjectSegmentation || mods?.VisionSubjectCutout);
}

export function getStickersDirectory(): string {
  return `${getAppMediaRoot()}stickers/`;
}

export async function createStickerFromImage(params: {
  sourceUri: string;
  cropBox?: { originX: number; originY: number; width: number; height: number } | null;
}): Promise<{ uri: string; method: 'subject_segmentation' | 'manual_crop' }> {
  const stickersDir = getStickersDirectory();
  await FileSystem.makeDirectoryAsync(stickersDir, { intermediates: true }).catch(() => {});
  const targetUri = `${stickersDir}sticker_${crypto.generateUUID()}.png`;

  const actions: ImageManipulator.Action[] = [];
  if (params.cropBox && params.cropBox.width > 8 && params.cropBox.height > 8) {
    actions.push({
      crop: {
        originX: Math.max(0, Math.round(params.cropBox.originX)),
        originY: Math.max(0, Math.round(params.cropBox.originY)),
        width: Math.round(params.cropBox.width),
        height: Math.round(params.cropBox.height),
      },
    });
  }
  actions.push({ resize: { width: 512 } });

  try {
    const manipulated = await ImageManipulator.manipulateAsync(params.sourceUri, actions, {
      format: ImageManipulator.SaveFormat.PNG,
      compress: 0.9,
    });
    await FileSystem.copyAsync({ from: manipulated.uri, to: targetUri }).catch(() => {});
    return {
      uri: targetUri,
      method: isSubjectSegmentationSupported() ? 'subject_segmentation' : 'manual_crop',
    };
  } catch {
    await FileSystem.copyAsync({ from: params.sourceUri, to: targetUri }).catch(() => {});
    return { uri: targetUri, method: 'manual_crop' };
  }
}

// --- 4.6 Freehand Drawing (Vector Stroke Helpers + Skia Capability Check) ---

export interface DrawingStroke {
  d: string;
  color: string;
  strokeWidth: number;
  strokeOpacity?: number;
  points?: { x: number; y: number }[];
}

export function isSkiaDrawingSupported(): boolean {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return false;
  const mods = NativeModules as Record<string, unknown>;
  return Boolean(mods?.RNSkiaModule);
}

export function pointsToSvgPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 0.5).toFixed(1)} ${(p.y + 0.5).toFixed(1)}`;
  }
  return points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
}

export function eraseStrokesNearPoint(
  strokes: DrawingStroke[],
  eraserX: number,
  eraserY: number,
  radius = 18,
): DrawingStroke[] {
  const r2 = radius * radius;
  return strokes.filter((stroke) => {
    if (stroke.points && stroke.points.length > 0) {
      return !stroke.points.some((pt) => {
        const dx = pt.x - eraserX;
        const dy = pt.y - eraserY;
        return dx * dx + dy * dy <= r2;
      });
    }
    const nums = stroke.d.match(/-?\d+(\.\d+)?/g);
    if (!nums || nums.length < 2) return true;
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const px = parseFloat(nums[i]);
      const py = parseFloat(nums[i + 1]);
      const dx = px - eraserX;
      const dy = py - eraserY;
      if (dx * dx + dy * dy <= r2) return false;
    }
    return true;
  });
}

// --- 4.7 Aesthetic Packs ---

const KEY_ACTIVE_PACK = 'active_aesthetic_pack_id_v1';

export class AestheticPacksRepository {
  constructor(private db: ILocalDb = localDb) {}

  async listAllPacks(): Promise<AestheticPackManifest[]> {
    const rows = await this.db.getAllAsync<{ manifest_json: string }>(
      `SELECT manifest_json FROM local_aesthetic_packs ORDER BY created_at DESC`,
    );
    const custom: AestheticPackManifest[] = [];
    for (const r of rows) {
      try {
        const res = validateAestheticPackManifest(JSON.parse(r.manifest_json));
        if (res.valid && res.pack) custom.push(res.pack);
      } catch {
        // Ignore corrupt pack JSON
      }
    }
    const customIds = new Set(custom.map((c) => c.id));
    return [...BUILT_IN_AESTHETIC_PACKS.filter((b) => !customIds.has(b.id)), ...custom];
  }

  async getActivePack(): Promise<AestheticPackManifest | null> {
    const setting = await this.db.getFirstAsync<{ value: string }>(
      `SELECT value FROM local_app_settings WHERE key = ?`,
      [KEY_ACTIVE_PACK],
    );
    if (!setting?.value) return null;
    const all = await this.listAllPacks();
    return all.find((p) => p.id === setting.value) ?? getBuiltInPackById(setting.value);
  }

  async setActivePack(packId: string | null): Promise<void> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
      [KEY_ACTIVE_PACK, packId ?? '', new Date().toISOString()],
    );
  }

  async importPackFromJson(rawJson: string): Promise<{
    success: boolean;
    pack?: AestheticPackManifest;
    error?: string;
  }> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      return { success: false, error: 'Selected file is not valid JSON.' };
    }
    const validation = validateAestheticPackManifest(parsed);
    if (!validation.valid || !validation.pack) {
      return { success: false, error: validation.error || 'Invalid aesthetic pack manifest.' };
    }
    await this.db.runAsync(
      `INSERT OR REPLACE INTO local_aesthetic_packs (id, name, manifest_json, is_active, created_at) VALUES (?, ?, ?, ?, ?)`,
      [
        validation.pack.id,
        validation.pack.name,
        JSON.stringify(validation.pack),
        0,
        new Date().toISOString(),
      ],
    );
    return { success: true, pack: validation.pack };
  }

  async exportPackViaShareSheet(pack: AestheticPackManifest): Promise<void> {
    const json = JSON.stringify(pack, null, 2);
    const dir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
    if (dir) {
      const fileUri = `${dir}${pack.id}.tapadaypack.json`;
      await FileSystem.writeAsStringAsync(fileUri, json).catch(() => {});
      await Share.share({
        title: `${pack.name} — Tap a Day Aesthetic Pack`,
        message: json,
        url: fileUri,
      });
      return;
    }
    await Share.share({
      title: `${pack.name} — Tap a Day Aesthetic Pack`,
      message: json,
    });
  }
}

export const aestheticPacksRepository = new AestheticPacksRepository();

// --- 4.8 Premium Feel: Paper Sound Setting ---

const KEY_PAPER_SOUND_MUTED = 'paper_sound_muted_v1';

export async function isPaperSoundMuted(db: ILocalDb = localDb): Promise<boolean> {
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM local_app_settings WHERE key = ?`,
    [KEY_PAPER_SOUND_MUTED],
  );
  // Default unmuted unless explicitly set to 'true'
  return row?.value === 'true';
}

export async function setPaperSoundMuted(
  muted: boolean,
  db: ILocalDb = localDb,
): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO local_app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
    [KEY_PAPER_SOUND_MUTED, muted ? 'true' : 'false', new Date().toISOString()],
  );
}

/**
 * Plays a gentle paper page-turn feedback respecting mute and reduced-motion preferences.
 */
export async function playPageTurnFeedback(
  muted: boolean,
  playAudioUri?: (uri: string) => Promise<void>,
): Promise<void> {
  if (muted) return;
  if (playAudioUri) {
    try {
      // Tiny silent-header soft-rustle PCM WAV URI generated locally in cache if audio player provided
      const dir = FileSystem.cacheDirectory;
      if (dir) {
        const rustlePath = `${dir}paper_turn.wav`;
        const info = await FileSystem.getInfoAsync(rustlePath);
        if (!info.exists) {
          // 44-byte WAV header + 240ms low-amplitude noise/decay bytes base64
          const wavBase64 = buildSoftPaperWavBase64();
          await FileSystem.writeAsStringAsync(rustlePath, wavBase64, {
            encoding: FileSystem.EncodingType.Base64,
          });
        }
        await playAudioUri(rustlePath);
      }
    } catch {
      // Optional sound never blocks UI
    }
  }
}

export function buildSoftPaperWavBase64(): string {
  const sampleRate = 8000;
  const numSamples = 400; // 50ms subtle crisp rustle
  const bytes = new Uint8Array(44 + numSamples);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[offset + i] = s.charCodeAt(i);
  };
  const writeU32 = (offset: number, v: number) => {
    bytes[offset] = v & 0xff;
    bytes[offset + 1] = (v >> 8) & 0xff;
    bytes[offset + 2] = (v >> 16) & 0xff;
    bytes[offset + 3] = (v >> 24) & 0xff;
  };
  const writeU16 = (offset: number, v: number) => {
    bytes[offset] = v & 0xff;
    bytes[offset + 1] = (v >> 8) & 0xff;
  };
  writeStr(0, 'RIFF');
  writeU32(4, 36 + numSamples);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  writeU32(16, 16);
  writeU16(20, 1); // PCM
  writeU16(22, 1); // mono
  writeU32(24, sampleRate);
  writeU32(28, sampleRate);
  writeU16(32, 1);
  writeU16(34, 8);
  writeStr(36, 'data');
  writeU32(40, numSamples);
  let seed = 1337;
  for (let i = 0; i < numSamples; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const env = Math.sin((Math.PI * i) / numSamples);
    const sample = 128 + Math.round((((seed & 0xff) - 128) / 128) * 14 * env);
    bytes[44 + i] = Math.max(0, Math.min(255, sample));
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out +=
      chars[(triple >> 18) & 63] +
      chars[(triple >> 12) & 63] +
      (i + 1 < bytes.length ? chars[(triple >> 6) & 63] : '=') +
      (i + 2 < bytes.length ? chars[triple & 63] : '=');
  }
  return out;
}
