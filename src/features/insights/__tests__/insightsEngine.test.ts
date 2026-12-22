import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { StatsService } from '../statsService';
import { SummarizerEngine } from '../summarizerEngine';
import {
  classifyMemoryTier,
  setDeviceCapabilitiesForTesting,
} from '@/src/platform/deviceCapabilities';
import { localAiManager, registerLocalSlmBridge } from '@/src/platform/localAi';
import * as featuresConfig from '@/src/config/features';
import * as FileSystem from 'expo-file-system/legacy';

describe('Deterministic Stats, Token-Budgeted RAG & Hybrid AI Summarizer', () => {
  let db: InMemoryDatabase;
  let repo: LocalMemoryRepository;
  let statsSvc: StatsService;
  let summarizer: SummarizerEngine;

  beforeEach(async () => {
    db = new InMemoryDatabase();
    await runLocalMigrations(db);
    repo = new LocalMemoryRepository(db);
    statsSvc = new StatsService(repo);
    summarizer = new SummarizerEngine(db, statsSvc);
    jest.restoreAllMocks();
    setDeviceCapabilitiesForTesting(null);
    registerLocalSlmBridge(null);
    jest.clearAllMocks();
  });

  async function seedSampleMemories() {
    const now = '2026-12-07T10:00:00.000Z';
    await repo.saveMemory({
      id: 'm1',
      owner_id: 'local_user',
      date: '2026-12-06',
      title: 'Sunday morning bakery trip',
      mood: 'happy',
      place_name: 'Old Delhi Bakery',
      is_highlight: true,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });
    await repo.saveItem({
      id: 'i1',
      memory_id: 'm1',
      item_type: 'text',
      text_content:
        'Picked up fresh cardamom buns and walked through the quiet market alley.',
      media_path: null,
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: 0,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });
    await repo.saveItem({
      id: 'i2',
      memory_id: 'm1',
      item_type: 'photo',
      text_content: 'Bakery bill',
      media_path: 'file:///app/bakery.jpg',
      latitude: null,
      longitude: null,
      place_name: null,
      ocr_text: 'Receipt Total 420 INR Cardamom Bun',
      ocr_status: 'done',
      ocr_updated_at: now,
      order_index: 1,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });

    await repo.saveMemory({
      id: 'm2',
      owner_id: 'local_user',
      date: '2026-12-07',
      title: 'Rainy evening coding',
      mood: 'calm',
      place_name: 'Home Desk',
      is_highlight: false,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });
    await repo.saveItem({
      id: 'i3',
      memory_id: 'm2',
      item_type: 'text',
      text_content: 'Optimized the mobile diary search engine while listening to rain.',
      media_path: null,
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: 0,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });
  }

  it('classifies low-end, mid-tier, and high-tier mobile RAM accurately', () => {
    expect(classifyMemoryTier(3072)).toBe('low_end');
    expect(classifyMemoryTier(4096)).toBe('low_end');
    expect(classifyMemoryTier(4600)).toBe('mid_tier');
    expect(classifyMemoryTier(8192)).toBe('high_tier');
    expect(classifyMemoryTier(null)).toBe('low_end');
  });

  it('computes exact zero-hallucination stats deterministically', async () => {
    await seedSampleMemories();
    const { stats } = await statsSvc.computeStats('month', new Date('2026-12-07T12:00:00Z'));

    expect(stats.totalMemories).toBe(2);
    expect(stats.highlightsCount).toBe(1);
    expect(stats.mediaCounts.photos).toBe(1);
    expect(stats.mediaCounts.ocrIndexedPhotos).toBe(1);
    expect(stats.streak.current).toBe(2);
    expect(stats.topPlaces.map((p) => p.name)).toContain('Old Delhi Bakery');
    expect(stats.moodBreakdown).toHaveLength(2);
  });

  it('generates and caches period summaries without SLM on low-end devices', async () => {
    await seedSampleMemories();
    setDeviceCapabilitiesForTesting({ tier: 'low_end', ramMb: 3072 });

    const first = await summarizer.generatePeriodSummary('month', {
      now: new Date('2026-12-07T12:00:00Z'),
    });
    expect(first.cached).toBe(false);
    expect(first.engine).toBe('extractive');
    expect(first.summaryText).toContain('2 memory pages');
    expect(first.summaryText).toContain('Old Delhi Bakery');

    const second = await summarizer.generatePeriodSummary('month', {
      now: new Date('2026-12-07T12:00:00Z'),
    });
    expect(second.cached).toBe(true);
    expect(second.summaryText).toBe(first.summaryText);
  });

  it('answers diary questions using OCR photo text and entries', async () => {
    await seedSampleMemories();

    const ans = await summarizer.answerDiaryQuestion('Cardamom receipt');
    expect(ans.engine).toBe('extractive');
    expect(ans.sources.length).toBeGreaterThan(0);
    expect(ans.sources[0].date).toBe('2026-12-06');
  });

  it('uses optional Local SLM bridge when downloaded on high-tier devices', async () => {
    jest.spyOn(featuresConfig, 'isFeatureEnabled').mockReturnValue(true);
    await seedSampleMemories();
    setDeviceCapabilitiesForTesting({ tier: 'high_tier', ramMb: 8192, hasNativeSlm: true });

    jest.spyOn(FileSystem, 'getInfoAsync').mockImplementation(async (uri: string) => {
      if (uri.includes('Llama-3.2-1B-Instruct')) {
        return { exists: true, size: 750 * 1024 * 1024, isDirectory: false } as any;
      }
      return { exists: false, isDirectory: false } as any;
    });

    const loadModelAsync = jest.fn(async () => {});
    const generateAsync = jest.fn(
      async () =>
        JSON.stringify({
          summary: 'You enjoyed a peaceful coding night and a warm cardamom bun bakery run.',
        }),
    );
    const unloadAsync = jest.fn(async () => {});

    registerLocalSlmBridge({ loadModelAsync, generateAsync, unloadAsync });

    const res = await summarizer.generatePeriodSummary('month', {
      preferredModelId: 'llama-3.2-1b-q4',
      forceRefresh: true,
      now: new Date('2026-12-07T12:00:00Z'),
    });

    expect(res.engine).toBe('local_slm');
    expect(res.modelId).toBe('llama-3.2-1b-q4');
    expect(loadModelAsync).toHaveBeenCalled();
    expect(generateAsync).toHaveBeenCalled();
    expect(res.summaryText).toContain('cardamom bun');

    await localAiManager.unloadActiveModel();
    expect(unloadAsync).toHaveBeenCalled();
  });
});
