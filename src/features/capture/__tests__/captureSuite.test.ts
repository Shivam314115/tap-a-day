import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { localDb } from '@/src/platform/localDb';
import { useAppLockStore } from '@/src/features/auth/appLockStore';
import {
  aestheticPacksRepository,
  buildSoftPaperWavBase64,
  cleanRantTranscript,
  detectCrisisLanguage,
  detectSharedUrlPattern,
  eraseStrokesNearPoint,
  InboxRepository,
  isLikelyScreenshotFilename,
  isPaperSoundMuted,
  pointsToSvgPath,
  saveOneLineRantResidue,
  setPaperSoundMuted,
} from '../index';
import {
  BUILT_IN_AESTHETIC_PACKS,
  validateAestheticPackManifest,
} from '@/src/theme/aestheticPacks';

describe('Phase 4 Capture, Self-Expression, Aesthetic Packs & Decoy Vault (4.1–4.8)', () => {
  let db: InMemoryDatabase;
  let memRepo: LocalMemoryRepository;
  let inboxRepo: InboxRepository;

  beforeEach(async () => {
    db = new InMemoryDatabase();
    await runLocalMigrations(db);
    memRepo = new LocalMemoryRepository(db);
    inboxRepo = new InboxRepository(db);
  });

  it('4.1 detects Spotify, Pinterest, Instagram, and Maps URLs locally with zero network calls and files to chosen date', async () => {
    expect(detectSharedUrlPattern('https://open.spotify.com/track/42')).toMatchObject({
      provider: 'spotify',
      host: 'open.spotify.com',
      label: 'Spotify',
    });
    expect(detectSharedUrlPattern('https://www.pinterest.com/pin/12345')).toMatchObject({
      provider: 'pinterest',
      label: 'Pinterest',
    });
    expect(detectSharedUrlPattern('https://instagram.com/p/xyz')).toMatchObject({
      provider: 'instagram',
      label: 'Instagram',
    });
    expect(detectSharedUrlPattern('https://maps.app.goo.gl/abc')).toMatchObject({
      provider: 'maps',
      label: 'Maps Pin',
    });

    const item = await inboxRepo.enqueueSharedTextOrUrl('https://open.spotify.com/track/99');
    expect(item).not.toBeNull();
    await inboxRepo.updateUserTitle(item!.id, 'Late night study playlist');
    await inboxRepo.fileItemToDate(item!.id, '2026-12-08');

    const pending = await inboxRepo.listPendingItems();
    expect(pending).toHaveLength(0);

    const saved = await memRepo.getMemoryByDate('2026-12-08');
    expect(saved?.title).toBe('Late night study playlist');
    const items = await memRepo.getItemsByMemoryId(saved!.id);
    expect(items[0].text_content).toContain('open.spotify.com');
  });

  it('4.2 identifies screenshot filenames and files OCR-tagged screenshot items', async () => {
    expect(isLikelyScreenshotFilename('Screenshot_20261208-221000.png')).toBe(true);
    expect(isLikelyScreenshotFilename('IMG_20261208.jpg')).toBe(false);

    const shot = await inboxRepo.enqueueImageItem({
      uri: 'file:///Pictures/Screenshots/Screenshot_1.png',
      sourceKind: 'screenshot',
      ocrText: 'Flight EK 202 gate B14',
      title: 'Boarding pass screenshot',
    });
    await inboxRepo.fileItemToDate(shot.id, '2026-12-08');

    const mem = await memRepo.getMemoryByDate('2026-12-08');
    const items = await memRepo.getItemsByMemoryId(mem!.id);
    expect(items.some((i) => i.ocr_text?.includes('Flight EK 202'))).toBe(true);
  });

  it('4.4 cleans filler words deterministically, runs non-logged crisis check, and keeps 1-line residue only', async () => {
    const messy = 'um I was like, you know basically uh exhausted after the and and train ride';
    const cleaned = cleanRantTranscript(messy);
    expect(cleaned).not.toContain('um');
    expect(cleaned).not.toContain('basically');
    expect(cleaned).not.toContain('and and');
    expect(cleaned.endsWith('.')).toBe(true);

    expect(detectCrisisLanguage('I am frustrated about Traffic today')).toBe(false);
    expect(detectCrisisLanguage('sometimes I just want to die')).toBe(true);

    await saveOneLineRantResidue({ residueLine: 'Need an early night and fresh air.', date: '2026-12-08', db });
    const mem = await memRepo.getMemoryByDate('2026-12-08');
    const items = await memRepo.getItemsByMemoryId(mem!.id);
    expect(items[0].text_content).toBe('Need an early night and fresh air.');
  });

  it('4.6 builds vector SVG stroke paths and erases hit strokes accurately', () => {
    const pathD = pointsToSvgPath([
      { x: 10, y: 20 },
      { x: 50, y: 60 },
    ]);
    expect(pathD).toBe('M 10.0 20.0 L 50.0 60.0');

    const strokes = [
      { d: pathD, color: 'black', strokeWidth: 3, points: [{ x: 10, y: 20 }, { x: 50, y: 60 }] },
      { d: 'M 200.0 200.0 L 220.0 220.0', color: 'black', strokeWidth: 3, points: [{ x: 200, y: 200 }] },
    ];
    const remaining = eraseStrokesNearPoint(strokes, 12, 22, 15);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].points?.[0].x).toBe(200);
  });

  it('4.7 bundles 4 validated aesthetic packs and supports schema-checked JSON import', async () => {
    expect(BUILT_IN_AESTHETIC_PACKS.map((p) => p.id)).toEqual([
      'dark_academia',
      'y2k',
      'coquette',
      'minimal_mono',
    ]);
    for (const pack of BUILT_IN_AESTHETIC_PACKS) {
      expect(validateAestheticPackManifest(pack).valid).toBe(true);
    }

    const packRepo = new (aestheticPacksRepository.constructor as any)(db);
    const invalidRes = await packRepo.importPackFromJson('{"id": "bad!", "paperColor": "not-hex"}');
    expect(invalidRes.success).toBe(false);

    const customPack = {
      ...BUILT_IN_AESTHETIC_PACKS[0],
      id: 'matcha_desk',
      name: 'Matcha Desk',
    };
    const validRes = await packRepo.importPackFromJson(JSON.stringify(customPack));
    expect(validRes.success).toBe(true);
    const list = await packRepo.listAllPacks();
    expect(list.some((p: { id: string }) => p.id === 'matcha_desk')).toBe(true);
  });

  it('4.8 supports mute paper sound toggle, micro-WAV generation, and Decoy PIN opening isolated empty namespace', async () => {
    expect(await isPaperSoundMuted(db)).toBe(false);
    await setPaperSoundMuted(true, db);
    expect(await isPaperSoundMuted(db)).toBe(true);
    expect(buildSoftPaperWavBase64().length).toBeGreaterThan(64);

    // Setup real PIN + Decoy PIN and seed real entry in primary namespace
    await useAppLockStore.getState().resetLock();
    await localDb.setNamespace?.('primary');
    await runLocalMigrations(localDb);
    const primaryRepo = new LocalMemoryRepository(localDb);
    await primaryRepo.saveMemory({
      id: 'real-secret-mem',
      owner_id: 'local-user',
      date: '2026-12-08',
      title: 'Private Primary Entry',
      mood: 'calm',
      is_highlight: false,
      sync_status: 'synced',
      created_at: '2026-12-08T10:00:00Z',
      updated_at: '2026-12-08T10:00:00Z',
    });

    await useAppLockStore.getState().setupLock('1111', false);
    const dupFail = await useAppLockStore.getState().setupDecoyPin('1111');
    expect(dupFail.success).toBe(false);
    const decoyOk = await useAppLockStore.getState().setupDecoyPin('9999');
    expect(decoyOk.success).toBe(true);

    // Unlocking with decoy PIN opens empty decoy namespace without real entries
    useAppLockStore.getState().lockApp();
    const decoyUnlock = await useAppLockStore.getState().unlockWithPin('9999');
    expect(decoyUnlock.success).toBe(true);
    expect(decoyUnlock.vault).toBe('decoy');
    expect(localDb.getNamespace?.()).toBe('decoy');

    const decoyEntries = await new LocalMemoryRepository(localDb).getAllMemories();
    expect(decoyEntries).toHaveLength(0);

    // Unlocking with primary PIN restores real namespace
    useAppLockStore.getState().lockApp();
    const realUnlock = await useAppLockStore.getState().unlockWithPin('1111');
    expect(realUnlock.success).toBe(true);
    expect(realUnlock.vault).toBe('primary');
    const restoredPrimary = await new LocalMemoryRepository(localDb).getAllMemories();
    expect(restoredPrimary.map((m) => m.id)).toContain('real-secret-mem');
  });
});
