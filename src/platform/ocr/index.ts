/**
 * Pluggable On-Device Photo OCR Adapter
 * Probes native ML Kit / Vision bridges cleanly via NativeModules without
 * breaking Expo Go / Web bundles, and allows custom native/test engine injection.
 */

import { NativeModules } from 'react-native';

export interface IOcrResult {
  available: boolean;
  text: string;
  blocksCount: number;
  engine: 'mlkit_native' | 'custom' | 'unavailable';
  error?: string;
}

export interface IOcrEngine {
  isAvailable(): boolean;
  recognizeTextAsync(imageUri: string): Promise<IOcrResult>;
}

/**
 * Normalizes messy OCR line breaks & noisy control characters while keeping
 * readable line groupings for search snippets & receipts.
 */
export function cleanOcrText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length >= 2)
    .join('\n')
    .trim();
}

export class PlatformOcrEngine implements IOcrEngine {
  isAvailable(): boolean {
    const mods = NativeModules as Record<string, any>;
    return Boolean(mods?.TextRecognition?.recognize || mods?.MlkitOcr?.detectFromUri);
  }

  async recognizeTextAsync(imageUri: string): Promise<IOcrResult> {
    const mods = NativeModules as Record<string, any>;

    // 1. @react-native-ml-kit/text-recognition (expects (url, script) on Android)
    if (mods?.TextRecognition?.recognize) {
      try {
        const normalizedUri = imageUri.startsWith('/') ? `file://${imageUri}` : imageUri;
        const res = await mods.TextRecognition.recognize(normalizedUri, 'Latin');
        const text = cleanOcrText(String(res?.text || ''));
        const blocksCount = Array.isArray(res?.blocks) ? res.blocks.length : text ? 1 : 0;
        return {
          available: true,
          text,
          blocksCount,
          engine: 'mlkit_native',
        };
      } catch (err: any) {
        return {
          available: true,
          text: '',
          blocksCount: 0,
          engine: 'mlkit_native',
          error: err?.message || 'Native OCR failed',
        };
      }
    }

    // 2. react-native-mlkit-ocr
    if (mods?.MlkitOcr?.detectFromUri) {
      try {
        const blocks = await mods.MlkitOcr.detectFromUri(imageUri);
        const lines = Array.isArray(blocks)
          ? blocks.map((b: any) => String(b?.text || '')).filter(Boolean)
          : [];
        const text = cleanOcrText(lines.join('\n'));
        return {
          available: true,
          text,
          blocksCount: lines.length,
          engine: 'mlkit_native',
        };
      } catch (err: any) {
        return {
          available: true,
          text: '',
          blocksCount: 0,
          engine: 'mlkit_native',
          error: err?.message || 'Native OCR failed',
        };
      }
    }

    return {
      available: false,
      text: '',
      blocksCount: 0,
      engine: 'unavailable',
      error: 'Native OCR requires an Android/iOS Dev Build with ML Kit linked.',
    };
  }
}

let customOcrEngine: IOcrEngine | null = null;
const defaultOcrEngine = new PlatformOcrEngine();

export function setOcrEngine(engine: IOcrEngine | null): void {
  customOcrEngine = engine;
}

export const ocrEngine: IOcrEngine = {
  isAvailable: () => (customOcrEngine ?? defaultOcrEngine).isAvailable(),
  recognizeTextAsync: (uri: string) =>
    (customOcrEngine ?? defaultOcrEngine).recognizeTextAsync(uri),
};
