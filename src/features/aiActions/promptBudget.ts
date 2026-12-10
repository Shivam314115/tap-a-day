import { z } from 'zod';
import { localAiManager } from '@/src/platform/localAi';

export interface ContextBlock {
  label?: string;
  content: string;
}

export interface BudgetedPromptResult {
  systemPrompt: string;
  userPrompt: string;
  estimatedInputTokens: number;
  budgetTokens: number;
  includedBlocks: number;
  truncatedBlocks: number;
}

/**
 * Conservative token estimator (~3.5 chars/token + message framing).
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 3.5);
}

/**
 * Packs system prompt, instruction, and prioritized context blocks into `maxContextTokens`,
 * reserving `maxOutputTokens` + chat template overhead so prompts never overflow `n_ctx`.
 */
export function buildBudgetedPrompt(params: {
  systemPrompt: string;
  instruction: string;
  contextBlocks: ContextBlock[];
  maxContextTokens?: number;
  maxOutputTokens?: number;
}): BudgetedPromptResult {
  const maxContextTokens = params.maxContextTokens ?? 1024;
  const maxOutputTokens = params.maxOutputTokens ?? 160;
  const templateOverhead = 48;

  const systemTokens = estimateTokens(params.systemPrompt);
  const instructionTokens = estimateTokens(params.instruction);
  const fixedTokens = systemTokens + instructionTokens + maxOutputTokens + templateOverhead;
  const availableContextTokens = Math.max(48, maxContextTokens - fixedTokens);

  const chosenLines: string[] = [];
  let usedContextTokens = 0;
  let includedBlocks = 0;
  let truncatedBlocks = 0;

  for (const block of params.contextBlocks) {
    const clean = block.content.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const formatted = block.label ? `${block.label}: ${clean}` : clean;
    const blockTokens = estimateTokens(formatted) + 2;

    if (usedContextTokens + blockTokens <= availableContextTokens) {
      chosenLines.push(formatted);
      usedContextTokens += blockTokens;
      includedBlocks++;
    } else {
      const remainingTokens = availableContextTokens - usedContextTokens;
      if (remainingTokens >= 24) {
        const maxChars = Math.max(40, Math.floor(remainingTokens * 3.2));
        const clipped = formatted.slice(0, maxChars);
        const lastSpace = clipped.lastIndexOf(' ');
        const safeClip = (lastSpace > 20 ? clipped.slice(0, lastSpace) : clipped).trim();
        if (safeClip) {
          chosenLines.push(`${safeClip}...`);
          usedContextTokens += estimateTokens(safeClip) + 2;
          includedBlocks++;
        }
      }
      truncatedBlocks++;
      break;
    }
  }

  const skippedCount = Math.max(0, params.contextBlocks.filter((b) => b.content.trim()).length - includedBlocks);
  const contextText = chosenLines.join('\n');
  const userPrompt = contextText
    ? `${params.instruction}\n\n${contextText}`
    : params.instruction;

  return {
    systemPrompt: params.systemPrompt,
    userPrompt,
    estimatedInputTokens: systemTokens + estimateTokens(userPrompt) + templateOverhead,
    budgetTokens: maxContextTokens - maxOutputTokens,
    includedBlocks,
    truncatedBlocks: Math.max(truncatedBlocks, skippedCount),
  };
}

export function extractJsonSubstring(raw: string): string | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw.trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  return candidate.slice(start, end + 1);
}

export async function runStructuredSlmWithRepair<T>(params: {
  modelId: string;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  repairHint: string;
  maxTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  onProgress?: (stage: 'loading' | 'generating' | 'unloading', progress01?: number) => void;
}): Promise<
  | { ok: true; data: T; modelId: string; usedRepair: boolean }
  | { ok: false; reason: string; usedRepair: boolean; cancelled?: boolean }
> {
  const attempt = async (userPrompt: string, unloadAfter: boolean) =>
    localAiManager.runInference({
      modelId: params.modelId,
      systemPrompt: params.systemPrompt,
      userPrompt,
      maxTokens: params.maxTokens ?? 160,
      temperature: 0.2,
      jsonMode: true,
      timeoutMs: params.timeoutMs ?? 15000,
      signal: params.signal,
      unloadAfter,
      onProgress: params.onProgress,
    });

  let firstRaw = '';
  try {
    const firstRes = await attempt(params.userPrompt, false);
    if (!firstRes?.text) {
      await localAiManager.unloadActiveModel();
      return { ok: false, reason: 'Empty model output', usedRepair: false };
    }
    firstRaw = firstRes.text;

    const jsonStr = extractJsonSubstring(firstRaw);
    if (jsonStr) {
      const parsed = params.schema.safeParse(JSON.parse(jsonStr));
      if (parsed.success) {
        await localAiManager.unloadActiveModel();
        return { ok: true, data: parsed.data, modelId: firstRes.modelId, usedRepair: false };
      }
    }
  } catch (err: any) {
    await localAiManager.unloadActiveModel();
    const msg = err?.message || 'Inference failed';
    return {
      ok: false,
      reason: msg,
      usedRepair: false,
      cancelled: /cancel/i.test(msg),
    };
  }

  // Exactly one repair retry when JSON or schema validation failed
  try {
    const repairPrompt = [
      'Your previous response was not valid JSON matching the required schema.',
      params.repairHint,
      `Broken output:\n${firstRaw.slice(0, 360)}`,
      'Return ONLY valid JSON.',
    ].join('\n');

    const repairedRes = await attempt(repairPrompt, true);
    if (!repairedRes?.text) {
      return { ok: false, reason: 'Repair produced empty output', usedRepair: true };
    }
    const jsonStr = extractJsonSubstring(repairedRes.text);
    if (jsonStr) {
      const parsed = params.schema.safeParse(JSON.parse(jsonStr));
      if (parsed.success) {
        return { ok: true, data: parsed.data, modelId: repairedRes.modelId, usedRepair: true };
      }
    }
    return { ok: false, reason: 'JSON validation failed after repair retry', usedRepair: true };
  } catch (err: any) {
    const msg = err?.message || 'Repair inference failed';
    return {
      ok: false,
      reason: msg,
      usedRepair: true,
      cancelled: /cancel/i.test(msg),
    };
  }
}
