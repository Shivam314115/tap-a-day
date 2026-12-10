/**
 * On-Device Voice Transcription (ASR) Adapter
 *
 * Uses `whisper.rn` (RNWhisper native module) when linked in a native build.
 * Sits strictly behind a capability check (`isSupported()`) so Expo Go / Web /
 * unsupported devices hide transcription UI cleanly while keeping audio working.
 */

import * as FileSystem from 'expo-file-system/legacy';
import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import { isFeatureEnabled } from '@/src/config/features';
import { getModelsDirectory } from '@/src/platform/localAi';

export interface VoiceAsrModelSpec {
  id: string;
  name: string;
  approxSizeMb: number;
  expectedMinBytes: number;
  expectedMaxBytes: number;
  filename: string;
  downloadUrl: string;
  description: string;
}

export const WHISPER_TINY_EN_SPEC: VoiceAsrModelSpec = {
  id: 'whisper-tiny-en-q5_1',
  name: 'Whisper Tiny (English Q5_1)',
  approxSizeMb: 31,
  expectedMinBytes: 24 * 1024 * 1024,
  expectedMaxBytes: 45 * 1024 * 1024,
  filename: 'ggml-tiny.en-q5_1.bin',
  downloadUrl:
    'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en-q5_1.bin',
  description: 'Smallest quantized English speech-to-text model (~31 MB) for offline voice notes.',
};

export interface IVoiceAsrBridge {
  transcribeFileAsync(audioUri: string, modelPath: string): Promise<string>;
}

let customAsrBridge: IVoiceAsrBridge | null = null;

export function registerVoiceAsrBridge(bridge: IVoiceAsrBridge | null): void {
  customAsrBridge = bridge;
}

export function isNativeWhisperLinked(): boolean {
  if (Platform.OS === 'web') return false;
  if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') {
    return false;
  }
  const mods = NativeModules as Record<string, unknown>;
  return Boolean(TurboModuleRegistry.get('RNWhisper') || mods?.RNWhisper);
}

class VoiceAsrService {
  private activeCancel: (() => Promise<void>) | null = null;

  isSupported(): boolean {
    if (!isFeatureEnabled('voiceTranscription')) return false;
    return Boolean(customAsrBridge) || isNativeWhisperLinked();
  }

  getModelSpec(): VoiceAsrModelSpec {
    return WHISPER_TINY_EN_SPEC;
  }

  getModelPath(): string {
    return `${getModelsDirectory()}${WHISPER_TINY_EN_SPEC.filename}`;
  }

  async isModelDownloaded(): Promise<boolean> {
    try {
      const uri = this.getModelPath();
      const info = await FileSystem.getInfoAsync(uri);
      if (!info.exists) return false;
      const size = Number((info as { size?: number }).size ?? 0);
      return (
        size >= WHISPER_TINY_EN_SPEC.expectedMinBytes &&
        size <= WHISPER_TINY_EN_SPEC.expectedMaxBytes
      );
    } catch {
      return false;
    }
  }

  async downloadModelWithConsent(
    onProgress?: (progress01: number) => void,
  ): Promise<{ success: boolean; error?: string; cancelled?: boolean }> {
    if (!this.isSupported()) {
      return { success: false, error: 'On-device speech recognition is unavailable on this build.' };
    }
    const dir = getModelsDirectory();
    if (dir) {
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
    }
    const targetUri = this.getModelPath();
    const partUri = `${targetUri}.part`;
    await FileSystem.deleteAsync(partUri, { idempotent: true }).catch(() => {});

    try {
      if (typeof FileSystem.createDownloadResumable !== 'function') {
        return { success: false, error: 'File download manager unavailable.' };
      }

      const task = FileSystem.createDownloadResumable(
        WHISPER_TINY_EN_SPEC.downloadUrl,
        partUri,
        {},
        (dp) => {
          if (dp.totalBytesExpectedToWrite > 0 && onProgress) {
            onProgress(Math.min(1, dp.totalBytesWritten / dp.totalBytesExpectedToWrite));
          }
        },
      );
      this.activeCancel = async () => {
        await task.cancelAsync().catch(() => {});
      };

      const res = await task.downloadAsync();
      this.activeCancel = null;
      if (!res?.uri) {
        await FileSystem.deleteAsync(partUri, { idempotent: true }).catch(() => {});
        return { success: false, cancelled: true, error: 'Model download cancelled.' };
      }

      const info = await FileSystem.getInfoAsync(res.uri);
      const size = Number((info as { size?: number }).size ?? 0);
      if (
        !info.exists ||
        size < WHISPER_TINY_EN_SPEC.expectedMinBytes ||
        size > WHISPER_TINY_EN_SPEC.expectedMaxBytes
      ) {
        await FileSystem.deleteAsync(partUri, { idempotent: true }).catch(() => {});
        return { success: false, error: 'Downloaded Whisper model failed size integrity check.' };
      }

      await FileSystem.deleteAsync(targetUri, { idempotent: true }).catch(() => {});
      if (typeof FileSystem.moveAsync === 'function') {
        await FileSystem.moveAsync({ from: res.uri, to: targetUri });
      } else {
        await FileSystem.copyAsync({ from: res.uri, to: targetUri });
        await FileSystem.deleteAsync(res.uri, { idempotent: true }).catch(() => {});
      }

      return { success: true };
    } catch (err: any) {
      this.activeCancel = null;
      await FileSystem.deleteAsync(partUri, { idempotent: true }).catch(() => {});
      return { success: false, error: err?.message || 'Failed to download Whisper model.' };
    }
  }

  async cancelDownload(): Promise<void> {
    if (this.activeCancel) {
      const fn = this.activeCancel;
      this.activeCancel = null;
      await fn();
    }
    await FileSystem.deleteAsync(`${this.getModelPath()}.part`, { idempotent: true }).catch(
      () => {},
    );
  }

  async deleteModel(): Promise<void> {
    await FileSystem.deleteAsync(this.getModelPath(), { idempotent: true }).catch(() => {});
  }

  async transcribeAudioAsync(audioUri: string): Promise<{
    supported: boolean;
    text: string;
    error?: string;
  }> {
    if (!this.isSupported()) {
      return {
        supported: false,
        text: '',
        error: 'On-device voice transcription is not supported on this device/build.',
      };
    }

    const ready = await this.isModelDownloaded();
    if (!ready) {
      return {
        supported: true,
        text: '',
        error: 'Whisper Tiny model is not downloaded yet.',
      };
    }

    if (customAsrBridge) {
      try {
        const text = await customAsrBridge.transcribeFileAsync(audioUri, this.getModelPath());
        return { supported: true, text: text.trim() };
      } catch (err: any) {
        return {
          supported: true,
          text: '',
          error: err?.message || 'Transcription failed.',
        };
      }
    }

    // Native RNWhisper fallback hook when linked without custom override
    try {
      const mods = NativeModules as Record<string, any>;
      if (mods?.RNWhisper?.initContext && mods?.RNWhisper?.transcribeFile) {
        const ctx = await mods.RNWhisper.initContext({ filePath: this.getModelPath() });
        try {
          const out = await mods.RNWhisper.transcribeFile(ctx.contextId ?? ctx, audioUri, {
            language: 'en',
          });
          return { supported: true, text: String(out?.result ?? out?.text ?? '').trim() };
        } finally {
          if (mods?.RNWhisper?.releaseContext) {
            await mods.RNWhisper.releaseContext(ctx.contextId ?? ctx).catch(() => {});
          }
        }
      }
    } catch (err: any) {
      return { supported: true, text: '', error: err?.message || 'Native Whisper failed.' };
    }

    return {
      supported: false,
      text: '',
      error: 'Native RNWhisper bridge unavailable.',
    };
  }
}

export const voiceAsr = new VoiceAsrService();
