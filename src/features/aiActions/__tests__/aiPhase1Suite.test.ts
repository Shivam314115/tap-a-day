import * as FileSystem from 'expo-file-system/legacy';
import { z } from 'zod';
import {
  composeFirstPersonDraft,
  detectLanguageHint,
  extractScoredSummary,
  extractTasksAndDates,
  resolveRelativeDatePhrase,
  suggestStrongestTitle,
  suggestTagsTfIdf,
} from '../deterministicAi';
import {
  buildBudgetedPrompt,
  runStructuredSlmWithRepair,
} from '../promptBudget';
import { runJournalAiAction } from '../journalAiActions';
import { useAiSettingsStore } from '../aiSettingsStore';
import {
  LOCAL_SLM_CATALOG,
  localAiManager,
  registerLocalSlmBridge,
  verifyModelFileIntegrity,
  canRunLocalSlm,
} from '@/src/platform/localAi';
import { setDeviceCapabilitiesForTesting } from '@/src/platform/deviceCapabilities';
import { FEATURES, isFeatureEnabled } from '@/src/config/features';
import * as featuresConfig from '@/src/config/features';

describe('Phase 1: Deterministic AI, Token Budget, JSON Repair, Cancellation & Integrity', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    registerLocalSlmBridge(null);
    setDeviceCapabilitiesForTesting(null);
    useAiSettingsStore.setState({ smartFeaturesEnabled: true, selectedModelId: null, loaded: true });
  });

  it('scores sentences for extractive summary and avoids near-duplicates', () => {
    const text = [
      'Today was busy.',
      'We visited the Botanical Gardens and photographed rare desert orchids in the glass conservatory.',
      'We visited the Botanical Gardens and photographed rare desert orchids in the glass dome.',
      'Later in the evening we cooked saffron risotto and listened to vinyl jazz records.',
    ].join(' ');

    const summary = extractScoredSummary(text, 2);
    expect(summary).toContain('Botanical Gardens');
    expect(summary).toContain('saffron risotto');
    expect(summary).not.toContain('glass dome');
  });

  it('suggests TF-IDF tags and strongest title', () => {
    const text =
      'Espresso tasting at Blue Bottle cafe. Tested single origin Ethiopian pour over coffee beans with cardamom notes.';
    const tags = suggestTagsTfIdf(text, 4);
    const title = suggestStrongestTitle(text);

    expect(tags.length).toBeGreaterThan(0);
    expect(tags.length).toBeLessThanOrEqual(4);
    expect(title.length).toBeLessThanOrEqual(72);
    expect(title).toContain('Espresso tasting');
  });

  it('resolves relative dates against entry date in local calendar time', () => {
    const entryDate = '2026-12-08'; // Tuesday
    expect(resolveRelativeDatePhrase('today', entryDate)).toBe('2026-12-08');
    expect(resolveRelativeDatePhrase('tomorrow', entryDate)).toBe('2026-12-09');
    expect(resolveRelativeDatePhrase('yesterday', entryDate)).toBe('2026-12-07');
    expect(resolveRelativeDatePhrase('in 3 days', entryDate)).toBe('2026-12-11');
    expect(resolveRelativeDatePhrase('next Friday', entryDate)).toBe('2026-12-11');
    expect(resolveRelativeDatePhrase('next week', entryDate)).toBe('2026-12-14');

    const extracted = extractTasksAndDates(
      'Remember to call Dr. Patel tomorrow. Must buy train tickets next week.',
      entryDate,
    );
    expect(extracted.tasks).toHaveLength(2);
    expect(extracted.tasks[0].resolvedDate).toBe('2026-12-09');
    expect(extracted.tasks[1].resolvedDate).toBe('2026-12-14');
  });

  it('composes first-person draft without inventing details and detects non-English hints', () => {
    const draft = composeFirstPersonDraft({
      typedNotes: ['Walked along the pier at sunset'],
      checklistItems: ['Stretch 10 mins'],
      ocrText: ['FERRY TERMINAL B4'],
    });
    expect(draft).toContain('Walked along the pier at sunset.');
    expect(draft).toContain('On my list today: Stretch 10 mins.');
    expect(draft).toContain('FERRY TERMINAL B4');
    expect(detectLanguageHint('Hoy fui al mercado porque tengo mucho trabajo')).toBe('spanish');
  });

  it('enforces strict context token budget across huge inputs', () => {
    const longNotes = Array.from({ length: 80 }, (_, idx) => ({
      label: `Entry ${idx + 1}`,
      content: 'This is a long reflection paragraph about hiking trails, mountain weather, and camp coffee.',
    }));

    const budgeted = buildBudgetedPrompt({
      systemPrompt: 'You are a private assistant.',
      instruction: 'Summarize.',
      contextBlocks: longNotes,
      maxContextTokens: 1024,
      maxOutputTokens: 160,
    });

    expect(budgeted.estimatedInputTokens).toBeLessThanOrEqual(1024 - 160);
    expect(budgeted.truncatedBlocks).toBeGreaterThan(0);
    expect(budgeted.includedBlocks).toBeGreaterThan(0);
  });

  it('performs at most one JSON repair retry and falls back cleanly on second failure', async () => {
    jest.spyOn(featuresConfig, 'isFeatureEnabled').mockReturnValue(true);
    const spec = LOCAL_SLM_CATALOG[0];
    setDeviceCapabilitiesForTesting({ ramMb: 4096, tier: 'low_end', hasNativeSlm: true });
    jest.spyOn(localAiManager, 'getDownloadedModels').mockResolvedValue([
      { spec, localUri: 'file:///mock/smol.gguf', sizeBytes: 255 * 1024 * 1024, verified: true },
    ]);

    const generateAsync = jest
      .fn()
      .mockResolvedValueOnce('not valid json at all')
      .mockResolvedValueOnce('{"summary": "Walked in the rain and drank tea."}');

    registerLocalSlmBridge({
      loadModelAsync: jest.fn(async () => {}),
      generateAsync,
      unloadAsync: jest.fn(async () => {}),
    });

    const repaired = await runStructuredSlmWithRepair({
      modelId: spec.id,
      systemPrompt: 'sys',
      userPrompt: 'usr',
      schema: z.object({ summary: z.string() }),
      repairHint: 'JSON {"summary": "string"}',
    });

    expect(repaired.ok).toBe(true);
    expect(repaired.usedRepair).toBe(true);
    expect(generateAsync).toHaveBeenCalledTimes(2);

    // Now fail twice -> deterministic fallback in runJournalAiAction
    generateAsync.mockResolvedValue('still broken {{{');
    const actionRes = await runJournalAiAction(
      'summary',
      { typedNotes: ['Went cycling by the canal. Saw two herons near the bridge.'] },
      { entryDate: '2026-12-08' },
    );
    expect(actionRes.engine).toBe('deterministic');
    expect(actionRes.status).toBe('fallback');
    expect(actionRes.usedRepair).toBe(true);
    expect(actionRes.text).toContain('cycling');
  });

  it('supports AbortSignal cancellation and stops active native generation', async () => {
    jest.spyOn(featuresConfig, 'isFeatureEnabled').mockReturnValue(true);
    const spec = LOCAL_SLM_CATALOG[0];
    setDeviceCapabilitiesForTesting({ ramMb: 4096, hasNativeSlm: true });
    jest.spyOn(localAiManager, 'getDownloadedModels').mockResolvedValue([
      { spec, localUri: 'file:///mock/smol.gguf', sizeBytes: 255 * 1024 * 1024, verified: true },
    ]);

    const stopAsync = jest.fn(async () => {});
    const unloadAsync = jest.fn(async () => {});
    registerLocalSlmBridge({
      loadModelAsync: jest.fn(async () => {}),
      generateAsync: () => new Promise(() => {}),
      stopAsync,
      unloadAsync,
    });

    const controller = new AbortController();
    setTimeout(() => controller.abort(), 30);

    const res = await runJournalAiAction(
      'summary',
      { typedNotes: ['Afternoon walk by the harbor.'] },
      { signal: controller.signal, entryDate: '2026-12-08' },
    );

    expect(res.status).toBe('cancelled');
    expect(res.engine).toBe('deterministic');
    expect(stopAsync).toHaveBeenCalled();
    expect(unloadAsync).toHaveBeenCalled();
  });

  it('rejects truncated or non-GGUF corrupt model files and never blocks on RAM reads', async () => {
    const spec360 = LOCAL_SLM_CATALOG[0];
    const spec1b = LOCAL_SLM_CATALOG[2];

    expect(canRunLocalSlm(spec360, { ramMb: 4096 } as any).allowed).toBe(true);
    expect(canRunLocalSlm(spec1b, { ramMb: 4096 } as any).allowed).toBe(true);
    expect(canRunLocalSlm(spec360, { ramMb: null } as any).allowed).toBe(true);

    jest.spyOn(FileSystem, 'getInfoAsync').mockResolvedValue({
      exists: true,
      size: 1024 * 1024, // 1 MB truncated file
      isDirectory: false,
    } as any);
    const truncated = await verifyModelFileIntegrity('file:///mock/model.gguf', spec360);
    expect(truncated.valid).toBe(false);
    expect(truncated.reason).toContain('incomplete');

    jest.spyOn(FileSystem, 'getInfoAsync').mockResolvedValue({
      exists: true,
      size: 368 * 1024 * 1024,
      isDirectory: false,
    } as any);
    (FileSystem as any).readAsStringAsync = jest.fn().mockResolvedValue('PGh0bWw+'); // "<html"
    const corrupt = await verifyModelFileIntegrity('file:///mock/model.gguf', spec360);
    expect(corrupt.valid).toBe(false);
    expect(corrupt.reason).toContain('GGUF');
  });

  it('respects Smart features toggle and feature entitlement config', async () => {
    useAiSettingsStore.setState({ smartFeaturesEnabled: false });
    const res = await runJournalAiAction('summary', {
      typedNotes: ['Quiet morning at the park.'],
    });
    expect(res.status).toBe('disabled');
    expect(FEATURES.cloudAccount.enabled).toBe(false);
    expect(isFeatureEnabled('smartFeatures')).toBe(true);
    expect(isFeatureEnabled('cloudAccount')).toBe(false);
  });
});
