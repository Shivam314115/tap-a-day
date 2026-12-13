/**
 * Note-Aware Image Context Synthesizer
 * Combines scanned photo OCR text + photo caption + that day's written journal
 * notes/title/mood/place so attached images carry rich searchable context in words.
 */

import { z } from 'zod';
import { isFeatureEnabled } from '@/src/config/features';
import { LocalMemory, LocalMemoryItem } from '@/src/features/memories/localMemoryRepository';
import { canRunLocalSlm, localAiManager } from '@/src/platform/localAi';
import { getDeviceAiCapabilities } from '@/src/platform/deviceCapabilities';
import { useAiSettingsStore } from '@/src/features/aiActions/aiSettingsStore';
import {
  buildBudgetedPrompt,
  ContextBlock,
  runStructuredSlmWithRepair,
} from '@/src/features/aiActions/promptBudget';

export interface ImageContextInput {
  photoCaption?: string | null;
  ocrText?: string | null;
  memory?: LocalMemory | null;
  siblingItems?: LocalMemoryItem[];
}

const ImageContextSchema = z.object({
  context: z.string().min(6),
});

export async function generateImageContext(
  input: ImageContextInput,
): Promise<string | null> {
  const cleanOcr = input.ocrText?.replace(/\s+/g, ' ').trim() || '';
  const cleanCaption = input.photoCaption?.trim() || '';
  const writtenNotes = (input.siblingItems || [])
    .filter((i) => i.item_type === 'text' && i.text_content?.trim())
    .map((i) => i.text_content!.trim())
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const noteSnippet =
    writtenNotes.length > 180 ? `${writtenNotes.slice(0, 177).trim()}...` : writtenNotes;

  if (!cleanOcr && !cleanCaption && !noteSnippet && !input.memory?.title && !input.memory?.place_name) {
    return null;
  }

  const caps = getDeviceAiCapabilities();
  const smartEnabled =
    isFeatureEnabled('smartFeatures') &&
    isFeatureEnabled('localSlm') &&
    useAiSettingsStore.getState().smartFeaturesEnabled;

  if (smartEnabled && localAiManager.hasInferenceBridge()) {
    try {
      const downloaded = await localAiManager.getDownloadedModels();
      const safeModel = downloaded.find((d) => canRunLocalSlm(d.spec, caps).allowed)?.spec;

      if (safeModel) {
        const contextBlocks: ContextBlock[] = [];
        if (input.memory?.title) {
          contextBlocks.push({ label: 'Entry title', content: input.memory.title });
        }
        if (input.memory?.mood) {
          contextBlocks.push({ label: 'Mood', content: input.memory.mood });
        }
        if (input.memory?.place_name) {
          contextBlocks.push({ label: 'Place', content: input.memory.place_name });
        }
        if (cleanCaption) {
          contextBlocks.push({ label: 'Photo caption', content: cleanCaption });
        }
        if (cleanOcr) {
          contextBlocks.push({ label: 'Text scanned in photo (OCR)', content: cleanOcr.slice(0, 320) });
        }
        if (noteSnippet) {
          contextBlocks.push({ label: 'Journal note from the same day', content: noteSnippet });
        }

        const budgeted = buildBudgetedPrompt({
          systemPrompt:
            'Write 1-2 short factual sentences describing the context of this journal photo using ONLY the OCR text and same-day journal notes.',
          instruction: 'Return JSON {"context": "..."}.',
          contextBlocks,
          maxContextTokens: safeModel.contextLimit,
          maxOutputTokens: 90,
        });

        const res = await runStructuredSlmWithRepair({
          modelId: safeModel.id,
          systemPrompt: budgeted.systemPrompt,
          userPrompt: budgeted.userPrompt,
          schema: ImageContextSchema,
          repairHint: 'Required JSON shape: {"context": "short factual description"}',
          maxTokens: 90,
          timeoutMs: 8000,
        });

        if (res.ok) {
          return res.data.context.trim();
        }
      }
    } catch {
      // Fallback smoothly to deterministic synthesis
    }
  }

  // Deterministic note-aware context synthesis (0 MB RAM, instant)
  const sentences: string[] = [];
  const headlineBits: string[] = [];
  if (input.memory?.title) headlineBits.push(`"${input.memory.title}"`);
  if (input.memory?.place_name) headlineBits.push(`at ${input.memory.place_name}`);
  if (input.memory?.mood) headlineBits.push(`(feeling ${input.memory.mood})`);

  if (cleanCaption && headlineBits.length > 0) {
    sentences.push(`Photo "${cleanCaption}" from ${headlineBits.join(' ')}.`);
  } else if (cleanCaption) {
    sentences.push(`Photo note: ${cleanCaption}.`);
  } else if (headlineBits.length > 0) {
    sentences.push(`Memory photo from ${headlineBits.join(' ')}.`);
  }

  if (cleanOcr) {
    const shortOcr = cleanOcr.length > 140 ? `${cleanOcr.slice(0, 137).trim()}...` : cleanOcr;
    sentences.push(`Detected text inside image: "${shortOcr}".`);
  }

  if (noteSnippet) {
    sentences.push(`Related journal note: "${noteSnippet}".`);
  }

  return sentences.length > 0 ? sentences.join(' ') : null;
}

/**
 * Automatically generates a concise, warm photo caption when posting an image
 * without a manual caption. Uses same-day title, mood, place, OCR text, or time of day.
 */
export function generateAutoPhotoCaption(input: {
  title?: string | null;
  mood?: string | null;
  placeName?: string | null;
  ocrText?: string | null;
  noteText?: string | null;
  date?: string | null;
  hourOfDay?: number;
}): string {
  const cleanOcr = input.ocrText?.trim();
  if (cleanOcr) {
    const firstLine = cleanOcr.split(/\r?\n/)[0].trim().slice(0, 48);
    if (firstLine.length >= 4) {
      return `Captured: "${firstLine}"`;
    }
  }

  const hour = input.hourOfDay ?? new Date().getHours();
  const timeLabel =
    hour < 11
      ? 'Morning moment'
      : hour < 16
        ? 'Afternoon snapshot'
        : hour < 20
          ? 'Golden hour'
          : 'Late-night frame';

  const parts: string[] = [timeLabel];
  if (input.title?.trim()) {
    parts.push(input.title.trim().slice(0, 36));
  } else if (input.placeName?.trim()) {
    parts.push(`at ${input.placeName.trim().slice(0, 30)}`);
  } else if (input.noteText?.trim()) {
    const firstSentence = input.noteText.trim().split(/[.!?\n]/)[0].trim().slice(0, 36);
    if (firstSentence.length >= 4) {
      parts.push(firstSentence);
    }
  } else if (input.mood?.trim()) {
    parts.push(`feeling ${input.mood.trim()}`);
  }

  return parts.join(' · ');
}
