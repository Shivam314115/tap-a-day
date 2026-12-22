/**
 * Native `llama.rn` Adapter for Local GGUF Small Language Model Inference
 * Safely checks whether the RNLlama TurboModule is linked in this binary
 * so Expo Go, Web, and Jest environments never trigger native calls.
 */

import { NativeModules, Platform, TurboModuleRegistry } from 'react-native';
import { isFeatureEnabled } from '@/src/config/features';
import {
  ILocalSlmBridge,
  registerLocalSlmBridge,
  SlmGenerateOptions,
} from './index';

interface LlamaContextLike {
  completion(
    params: {
      messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
      n_predict?: number;
      temperature?: number;
      response_format?: { type: string };
      stop?: string[];
    },
    onToken?: () => void,
  ): Promise<{ text?: string } | null>;
  stopCompletion(): Promise<void>;
  release(): Promise<void>;
}

type InitLlamaFn = (options: {
  model: string;
  n_ctx: number;
  n_batch: number;
  n_threads: number;
  use_mlock: boolean;
}) => Promise<LlamaContextLike>;

function loadInitLlama(): InitLlamaFn | null {
  if (!isFeatureEnabled('localSlm')) return null;
  try {
    // Lazy require avoids bundling native llama.rn binaries when localSlm is disabled.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('llama.rn') as { initLlama?: InitLlamaFn } | null;
    return typeof mod?.initLlama === 'function' ? mod.initLlama : null;
  } catch {
    return null;
  }
}

export function isLlamaNativeLinked(): boolean {
  if (!isFeatureEnabled('localSlm')) return false;
  if (Platform.OS === 'web') return false;
  if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') {
    return false;
  }
  const mods = NativeModules as Record<string, unknown>;
  return Boolean(TurboModuleRegistry.get('RNLlama') || mods?.RNLlama);
}

export function createLlamaSlmBridge(): ILocalSlmBridge {
  let activeContext: LlamaContextLike | null = null;

  return {
    async loadModelAsync(modelPath, options) {
      if (activeContext) {
        await activeContext.release().catch(() => {});
        activeContext = null;
      }
      const initLlama = loadInitLlama();
      if (!initLlama) {
        throw new Error('On-device LLM runtime is disabled in this build.');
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
