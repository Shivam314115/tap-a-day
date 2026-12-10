/**
 * Native `llama.rn` Adapter for Local GGUF Small Language Model Inference
 * Safely checks whether the RNLlama TurboModule is linked in this binary
 * so Expo Go, Web, and Jest environments never trigger native calls.
 */

import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import { initLlama, type LlamaContext } from 'llama.rn';
import {
  ILocalSlmBridge,
  registerLocalSlmBridge,
  SlmGenerateOptions,
} from './index';

export function isLlamaNativeLinked(): boolean {
  if (Platform.OS === 'web') return false;
  if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') {
    return false;
  }
  const mods = NativeModules as Record<string, unknown>;
  return Boolean(TurboModuleRegistry.get('RNLlama') || mods?.RNLlama);
}

export function createLlamaSlmBridge(): ILocalSlmBridge {
  let activeContext: LlamaContext | null = null;

  return {
    async loadModelAsync(modelPath, options) {
      if (activeContext) {
        await activeContext.release().catch(() => {});
        activeContext = null;
      }
      activeContext = await initLlama({
        model: modelPath,
        n_ctx: Math.min(options.nCtx, 1024),
        n_batch: 128,
        n_threads: Math.min(options.nThreads, 2),
        use_mlock: false,
      });
    },

    async generateAsync(
      systemPrompt: string,
      userPrompt: string,
      maxTokens: number,
      options?: SlmGenerateOptions,
    ) {
      if (!activeContext) {
        throw new Error('SLM context not initialized');
      }
      let tokenCount = 0;
      const res = await activeContext.completion(
        {
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          n_predict: maxTokens,
          temperature: options?.temperature ?? 0.2,
          response_format: options?.jsonMode ? { type: 'json_object' } : undefined,
          stop: ['<|im_end|>', '<|eot_id|>', '</s>'],
        },
        () => {
          tokenCount++;
          options?.onToken?.(tokenCount);
        },
      );
      return res?.text ?? '';
    },

    async stopAsync() {
      if (!activeContext) return;
      await activeContext.stopCompletion().catch(() => {});
    },

    async unloadAsync() {
      if (!activeContext) return;
      const ctx = activeContext;
      activeContext = null;
      await ctx.release().catch(() => {});
    },
  };
}

let isRegistered = false;

/**
 * Registers the native `llama.rn` bridge once at startup when running inside
 * a compiled Dev Client / Release APK/IPA that includes `RNLlama`.
 */
export function initializeLocalSlmBridge(): boolean {
  if (isRegistered) return true;
  if (!isLlamaNativeLinked()) return false;

  registerLocalSlmBridge(createLlamaSlmBridge());
  isRegistered = true;
  return true;
}
