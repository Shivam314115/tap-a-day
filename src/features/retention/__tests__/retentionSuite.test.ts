import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import {
  LocalMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { StatsService } from '@/src/features/insights/statsService';
import { TaskRepository } from '@/src/features/tasks/taskRepository';
import { OrganizationRepository } from '@/src/features/organization/organizationRepository';
import {
  CAPSULE_HONESTY_DISCLOSURE,
  CapsulesRepository,
  canSealMoreCapsules,
  filterOutSealedMemories,
} from '../capsulesRepository';
import {
  composePastYouLetter,
  findOnThisDayMemories,
  findRelatedMemories,
} from '../echoesAndLetters';
import { analyzePatterns, MIN_PATTERN_SAMPLE } from '../patternsAnalyzer';
import {
  buildChapterRecap,
  buildSemesterPresets,
  ChaptersRepository,
  DAY_TEMPLATES,
  FocusSessionRepository,
} from '../chaptersAndTemplates';
import {
  CollectibleSealsRepository,
  CringeProudRepository,
  pickCringeOrProudCandidate,
  pickRouletteMemory,
  summarizeCringeProudTally,
} from '../rouletteCringeSeals';
import {
  assembleDayDraftFromSignals,
  computeTopJournalRegions,
  saveDayDraftAsEntry,
} from '../dayDraftAndGeofence';

function makeMemory(id: string, date: string, overrides: Partial<LocalMemory> = {}): LocalMemory {
  const ts = `${date}T12:00:00Z`;
  return {
    id,
    owner_id: 'local-user',
    date,
    title: overrides.title ?? `Entry ${date}`,
    mood: overrides.mood === undefined ? 'calm' : overrides.mood,
    place_name: overrides.place_name ?? null,
    latitude: overrides.latitude ?? null,
    longitude: overrides.longitude ?? null,
    is_highlight: overrides.is_highlight ?? false,
    is_pinned: false,
    sync_status: 'synced',
    created_at: overrides.created_at ?? ts,
    updated_at: overrides.updated_at ?? ts,
  };
}

function makeTextItem(id: string, memoryId: string, text: string, date = '2026-12-08'): LocalMemoryItem {
  const ts = `${date}T12:00:00Z`;
  return {
    id,
    memory_id: memoryId,
    item_type: 'text',
    text_content: text,
    media_path: null,
    latitude: null,
    longitude: null,
    place_name: null,
    order_index: 0,
    sync_status: 'synced',
    created_at: ts,
    updated_at: ts,
  };
}

describe('Phase 3 Retention Suite (3.1–3.11)', () => {
  let db: InMemoryDatabase;
  let memRepo: LocalMemoryRepository;
  let capsulesRepo: CapsulesRepository;
  let chaptersRepo: ChaptersRepository;
  let cringeRepo: CringeProudRepository;
  let sealsRepo: CollectibleSealsRepository;
  let focusRepo: FocusSessionRepository;

  beforeEach(async () => {
    db = new InMemoryDatabase();
    await runLocalMigrations(db);
    memRepo = new LocalMemoryRepository(db);
    capsulesRepo = new CapsulesRepository(db);
    chaptersRepo = new ChaptersRepository(db);
    cringeRepo = new CringeProudRepository(db);
    sealsRepo = new CollectibleSealsRepository(db);
    focusRepo = new FocusSessionRepository(db);
  });

  it('3.1 Day Draft assembles photo EXIF place, weather, steps, and saves locally on user Keep', async () => {
    const draft = assembleDayDraftFromSignals({
      date: '2026-12-08',
      photos: [
        {
          id: 'asset-1',
          uri: 'file:///DCIM/IMG_001.jpg',
          filename: 'IMG_001.jpg',
          creationTime: Date.now(),
          latitude: 35.6762,
          longitude: 139.6503,
          placeLabel: 'Shibuya Park',
        },
      ],
      cachedWeather: 'Crisp 14C clear',
      stepsCount: 7420,
    });

    expect(draft.placeName).toBe('Shibuya Park');
    expect(draft.bodyText).toContain('Captured 1 photo today.');
    expect(draft.bodyText).toContain('Shibuya Park');
    expect(draft.bodyText).toContain('Crisp 14C clear');
    expect(draft.bodyText).toContain('7,420');

    const memId = await saveDayDraftAsEntry(draft, db);
    const saved = await memRepo.getMemoryById(memId);
    const savedItems = await memRepo.getItemsByMemoryId(memId);
    expect(saved?.place_name).toBe('Shibuya Park');
    expect(savedItems.some((i) => i.item_type === 'photo' && i.media_path === 'file:///DCIM/IMG_001.jpg')).toBe(true);
  });

  it('3.2 & 3.8 Echoes, Related Memories, and Past-You Letters cite verbatim user quotes and respect sealed capsules', async () => {
    const refDate = new Date('2026-12-08T12:00:00Z');
    const m2025SameDay = makeMemory('m-2025-1208', '2025-12-08', { title: 'Rainy ramen shop' });
    const m2025Sealed = makeMemory('m-2025-sealed', '2025-12-08', { title: 'Secret note' });
    const m2024 = makeMemory('m-2024-1208', '2024-12-08', { title: 'Winter lantern walk' });
    const mToday = makeMemory('m-2026-1208', '2026-12-08', { title: 'Noodles tonight' });

    const allMems = [mToday, m2025SameDay, m2025Sealed, m2024];
    for (const m of allMems) await memRepo.saveMemory(m);

    const item1 = makeTextItem(
      'i1',
      m2025SameDay.id,
      'Walked through Shinjuku rain and ordered warm miso ramen with friends. Felt grateful to slow down.',
      '2025-12-08',
    );
    const itemSecret = makeTextItem('i2', m2025Sealed.id, 'Do not peek before 2028.', '2025-12-08');
    const item2024 = makeTextItem('i3', m2024.id, 'Lantern lights reflected in the canal.', '2024-12-08');
    await memRepo.saveItem(item1);
    await memRepo.saveItem(itemSecret);
    await memRepo.saveItem(item2024);

    const itemsMap = new Map<string, LocalMemoryItem[]>([
      [m2025SameDay.id, [item1]],
      [m2025Sealed.id, [itemSecret]],
      [m2024.id, [item2024]],
    ]);
    const sealedIds = new Set<string>([m2025Sealed.id]);

    const echoes = findOnThisDayMemories(allMems, itemsMap, sealedIds, refDate);
    expect(echoes.map((e) => e.memory.id)).toEqual(['m-2025-1208', 'm-2024-1208']);
    expect(echoes[0].yearsAgo).toBe(1);
    expect(echoes[1].yearsAgo).toBe(2);

    const related = await findRelatedMemories({
      db,
      currentMemoryId: mToday.id,
      currentDate: mToday.date,
      draftText: 'Rainy evening craving warm miso ramen after walking outside',
      allMemories: allMems,
      itemsByMemoryId: itemsMap,
      sealedMemoryIds: sealedIds,
      limit: 3,
    });
    expect(related.map((r) => r.memoryId)).toContain('m-2025-1208');
    expect(related.map((r) => r.memoryId)).not.toContain('m-2025-sealed');

    const letter = composePastYouLetter(allMems, itemsMap, sealedIds, refDate);
    expect(letter).not.toBeNull();
    expect(letter?.priorYear).toBe(2025);
    expect(letter?.quotes[0]).toEqual({
      date: '2025-12-08',
      sentence: 'Walked through Shinjuku rain and ordered warm miso ramen with friends.',
    });
    expect(letter?.quotes.some((q) => q.sentence.includes('Do not peek'))).toBe(false);
  });

  it('3.3 & 3.4 Time Capsules enforce free limit, hide sealed memories from stats/AI/recent, and Roulette avoids sealed entries', async () => {
    expect(CAPSULE_HONESTY_DISCLOSURE).toContain('app-level lock');
    expect(CAPSULE_HONESTY_DISCLOSURE).toContain('not cryptographic');
    expect(canSealMoreCapsules(1, { freeLimit: 1, hasPlusEntitlement: false }).allowed).toBe(false);
    expect(canSealMoreCapsules(1, { freeLimit: 1, hasPlusEntitlement: true }).allowed).toBe(true);

    const m1 = makeMemory('cap-m1', '2026-10-01', { title: 'Visible Day', mood: 'happy' });
    const m2 = makeMemory('cap-m2', '2026-10-02', { title: 'Hidden Capsule Day', mood: 'calm' });
    await memRepo.saveMemory(m1);
    await memRepo.saveMemory(m2);
    await memRepo.saveItem(makeTextItem('ci-1', m1.id, 'Normal visible journal entry.'));
    await memRepo.saveItem(makeTextItem('ci-2', m2.id, 'Confidential future capsule content.'));

    const failPast = await capsulesRepo.sealMemory({
      memoryId: m2.id,
      unlockDate: '2026-10-01',
      todayStr: '2026-12-08',
    });
    expect(failPast.success).toBe(false);

    const seal1 = await capsulesRepo.sealMemory({
      memoryId: m2.id,
      unlockDate: '2027-12-20',
      todayStr: '2026-12-08',
      freeLimit: 1,
      hasPlusEntitlement: false,
    });
    expect(seal1.success).toBe(true);

    const seal2Blocked = await capsulesRepo.sealMemory({
      memoryId: m1.id,
      unlockDate: '2027-12-25',
      todayStr: '2026-12-08',
      freeLimit: 1,
      hasPlusEntitlement: false,
    });
    expect(seal2Blocked.success).toBe(false);

    const sealedIds = await capsulesRepo.getSealedMemoryIds('2026-12-08');
    expect(sealedIds.has(m2.id)).toBe(true);

    const statsSvc = new StatsService(memRepo);
    const { memories: visibleInStats } = await statsSvc.computeStats('all', new Date('2026-12-08T12:00:00Z'));
    expect(visibleInStats.map((m) => m.id)).toEqual([m1.id]);

    const roulette = pickRouletteMemory({
      memories: [m1, m2],
      itemsByMemoryId: new Map(),
      sealedMemoryIds: sealedIds,
      mode: 'weighted_photo_mood',
      todayStr: '2026-12-08',
      randomFn: () => 0.99,
    });
    expect(roulette?.id).toBe(m1.id);
    expect(filterOutSealedMemories([m1, m2], sealedIds)).toHaveLength(1);
  });

  it('3.5 Patterns require >= 14 samples, compute cautious non-causal insights, and expose sample size', async () => {
    const taskRepo = new TaskRepository(db);
    const orgRepo = new OrganizationRepository(db);

    const smallReport = analyzePatterns({
      memories: [makeMemory('p1', '2026-11-01', { mood: 'happy' })],
      itemsByMemoryId: new Map(),
      tasks: [],
      taggedMemories: [],
      sealedMemoryIds: new Set(),
    });
    expect(smallReport.sufficient).toBe(false);
    expect(smallReport.requiredSampleSize).toBe(MIN_PATTERN_SAMPLE);

    const mems: LocalMemory[] = [];
    const itemsMap = new Map<string, LocalMemoryItem[]>();
    const tasks = [];
    for (let i = 1; i <= 16; i++) {
      const day = String(i).padStart(2, '0');
      const date = `2026-11-${day}`;
      const isGood = i % 2 === 0;
      const mem = makeMemory(`pat-${i}`, date, { mood: isGood ? 'happy' : 'calm' });
      mems.push(mem);
      await memRepo.saveMemory(mem);
      const item = makeTextItem(
        `pat-i-${i}`,
        mem.id,
        isGood ? 'Long energizing reflection after morning run outdoors with clear head and steady breathing.' : 'Short note.',
        date,
      );
      itemsMap.set(mem.id, [item]);
      await memRepo.saveItem(item);

      const t = await taskRepo.createTask({ date, title: 'Hydrate', habitKey: 'water' });
      if (isGood) {
        const toggled = await taskRepo.toggleTask(t.id);
        if (toggled) tasks.push(toggled);
      } else {
        tasks.push(t);
      }
      if (isGood) {
        await orgRepo.setMemoryTags(mem.id, ['outdoors']);
      }
    }

    const tagged = await orgRepo.getAllTaggedMemories();
    const fullReport = analyzePatterns({
      memories: mems,
      itemsByMemoryId: itemsMap,
      tasks,
      taggedMemories: tagged,
      sealedMemoryIds: new Set(),
    });

    expect(fullReport.sufficient).toBe(true);
    expect(fullReport.sampleSize).toBe(16);
    expect(fullReport.patterns.length).toBeGreaterThanOrEqual(2);
    expect(fullReport.disclaimer).toContain('not cause and effect');
    for (const pat of fullReport.patterns) {
      expect(pat.sampleSize).toBeGreaterThanOrEqual(14);
      expect(pat.description).not.toMatch(/\bcauses?\b/i);
    }
  });

  it('3.6 & 3.7 Chapters use user-only sentences & places, Day Templates & Focus Timer create stubs', async () => {
    const presets = buildSemesterPresets(2026);
    expect(presets).toHaveLength(3);
    expect(DAY_TEMPLATES.map((t) => t.id)).toEqual(['exam_day', 'gym_day', 'trip', 'date_night']);

    const chapter = await chaptersRepo.saveChapter({
      title: 'Fall 2026',
      startDate: '2026-09-01',
      endDate: '2026-12-20',
      presetKey: 'fall_semester',
    });
    const m = makeMemory('ch-1', '2026-10-12', { place_name: 'Science Library', mood: 'calm' });
    const item = makeTextItem(
      'ch-i1',
      m.id,
      'Finished reading the organic chemistry chapter before sunset and felt ready.',
      '2026-10-12',
    );
    const recap = buildChapterRecap({
      chapter,
      memories: [m],
      itemsByMemoryId: new Map([[m.id, [item]]]),
      sealedMemoryIds: new Set(),
    });
    expect(recap.entryCount).toBe(1);
    expect(recap.places[0].placeName).toBe('Science Library');
    expect(recap.extractiveSentences[0].sentence).toContain('organic chemistry');

    const stub = await focusRepo.recordSessionAsEntryStub({
      date: '2026-12-08',
      durationSec: 1500,
      label: 'Thesis Outline',
      photoUri: 'file:///desk.jpg',
    });
    const focusItems = await memRepo.getItemsByMemoryId(stub.memoryId);
    expect(focusItems.some((i) => i.text_content?.includes('25 min'))).toBe(true);
    expect(focusItems.some((i) => i.item_type === 'photo' && i.media_path === 'file:///desk.jpg')).toBe(true);
  });

  it('3.9, 3.10 & 3.11 Cringe/Proud prefers 2yr+ entries, Collectible Seals never regress, Time Map caps regions', async () => {
    const oldMem = makeMemory('old-2023', '2023-06-15', { title: 'Awkward concert poem' });
    const recentMem = makeMemory('new-2026', '2026-06-15', { title: 'Summer picnic' });
    const picked = pickCringeOrProudCandidate({
      memories: [recentMem, oldMem],
      reviewedMemoryIds: new Set(),
      sealedMemoryIds: new Set(),
      referenceDate: new Date('2026-12-08T12:00:00Z'),
    });
    expect(picked?.memory.id).toBe('old-2023');
    expect(picked?.isAtLeastTwoYearsOld).toBe(true);

    await cringeRepo.saveVote(oldMem.id, 'proud');
    await cringeRepo.saveVote(recentMem.id, 'cringe');
    const votes = await cringeRepo.listVotes();
    const tally = summarizeCringeProudTally(votes);
    expect(tally.proudCount).toBe(1);
    expect(tally.cringeCount).toBe(1);

    const sealsAfter = await sealsRepo.evaluateAndUnlockSeals({
      memories: [oldMem, recentMem],
      hasVoiceMemo: true,
      openedAfterOneYearCount: 1,
      chaptersCount: 1,
      cringeProudCount: 5,
    });
    expect(sealsAfter.find((s) => s.key === 'first_voice_memo')?.unlocked).toBe(true);
    expect(sealsAfter.find((s) => s.key === 'capsule_opened_1yr')?.unlocked).toBe(true);

    // Even if passed empty stats later, unlocked seals stay unlocked (no loss states)
    const persistedSeals = await sealsRepo.evaluateAndUnlockSeals({
      memories: [],
      hasVoiceMemo: false,
      openedAfterOneYearCount: 0,
      chaptersCount: 0,
      cringeProudCount: 0,
    });
    expect(persistedSeals.find((s) => s.key === 'capsule_opened_1yr')?.unlocked).toBe(true);

    // 3.11 Time Map pings region limit capping
    const placeMems: LocalMemory[] = [];
    for (let i = 0; i < 30; i++) {
      placeMems.push(
        makeMemory(`geo-${i}`, `2026-01-${String((i % 28) + 1).padStart(2, '0')}`, {
          place_name: `Spot ${i}`,
          latitude: 37.7 + i * 0.01,
          longitude: -122.4 - i * 0.01,
        }),
      );
    }
    const regionsIosCapped = computeTopJournalRegions(placeMems, new Map(), 20);
    expect(regionsIosCapped).toHaveLength(20);
  });
});
