import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '@/src/theme';
import {
  clearDevFeatureOverrides,
  setDevFeatureOverride,
} from '@/src/config/features';
import {
  backgroundJobQueue,
  registerDefaultBackgroundJobs,
} from '@/src/features/background';
import { localDb } from '@/src/platform/localDb';
import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { setFaceMatchProviderForTesting } from '@/src/platform/faceMatch';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { capsulesRepository } from '@/src/features/retention/capsulesRepository';
import * as sharedTripsService from '@/src/features/sharedTrips/sharedTripsService';
import FaceMatchScreen from '@/app/face-match';
import {
  buildFaceIdQrUri,
  deleteAllFaceMatchData,
  enrollSelfAndBuildFaceQr,
  FACE_MATCH_CONSENT_COPY,
  getStoredFaceMatchResults,
  grantFaceMatchConsent,
  hasFaceMatchConsent,
  importFriendFaceQr,
  listFaceContacts,
  parseFaceIdQrUri,
  quantizeEmbedding,
  scanPhotosForFaceContacts,
  sendMatchedPhotosToTrip,
} from '../faceMatchService';

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactMod = require('react');
  return {
    useRouter: () => ({
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
    }),
    useFocusEffect: (cb: () => void) => {
      ReactMod.useEffect(() => {
        cb();
      }, [cb]);
    },
  };
});

describe('On-Device Face Matching (v2 Phase 4)', () => {
  let db: InMemoryDatabase;

  beforeEach(async () => {
    jest.clearAllMocks();
    await clearDevFeatureOverrides();
    setFaceMatchProviderForTesting(null);
    db = new InMemoryDatabase();
    await runLocalMigrations(db);
    await localDb.init();
    await runLocalMigrations(localDb);
    await deleteAllFaceMatchData(localDb);
  });

  afterEach(async () => {
    setFaceMatchProviderForTesting(null);
    await clearDevFeatureOverrides();
    jest.restoreAllMocks();
  });

  it('quantizes embeddings and roundtrips Face-ID QR payloads', () => {
    const q = quantizeEmbedding([3, 4], 3);
    expect(q).toEqual([0.6, 0.8]);

    const uri = buildFaceIdQrUri({ displayName: 'Aarav', embedding: [3, 4, 0] });
    expect(uri.startsWith('tapaday://face?')).toBe(true);

    const parsed = parseFaceIdQrUri(uri);
    expect(parsed.displayName).toBe('Aarav');
    expect(parsed.embedding[0]).toBeCloseTo(0.6, 2);
    expect(parsed.embedding[1]).toBeCloseTo(0.8, 2);

    expect(() => parseFaceIdQrUri('https://example.com/nope')).toThrow(/Invalid Face-ID QR/i);
    expect(() => parseFaceIdQrUri('tapaday://face?n=Bob&v=bad')).toThrow(/Corrupted/i);
  });

  it('requires explicit consent before enrolling or importing friend Face-IDs', async () => {
    expect(await hasFaceMatchConsent(db)).toBe(false);

    const sampleQr = buildFaceIdQrUri({ displayName: 'Meera', embedding: [1, 0, 0] });
    await expect(importFriendFaceQr(sampleQr, db)).rejects.toThrow(/privacy notice/i);
    await expect(
      enrollSelfAndBuildFaceQr({ displayName: 'Me', selfieUri: 'file:///selfie.jpg' }, db),
    ).rejects.toThrow(/privacy notice/i);

    await grantFaceMatchConsent(db);
    expect(await hasFaceMatchConsent(db)).toBe(true);

    const contact = await importFriendFaceQr(sampleQr, db);
    expect(contact.display_name).toBe('Meera');
    expect((await listFaceContacts(db)).length).toBe(1);

    setFaceMatchProviderForTesting({
      isAvailable: () => true,
      extractFaceEmbedding: async () => [0.8, 0.6, 0],
      detectFacesInPhoto: async () => [],
      cosineSimilarity: (a, b) => a.reduce((s, v, i) => s + v * (b[i] ?? 0), 0),
    });
    const enrolled = await enrollSelfAndBuildFaceQr(
      { displayName: 'Shivam', selfieUri: 'file:///selfie.jpg' },
      db,
    );
    expect(enrolled.qrUri.startsWith('tapaday://face?')).toBe(true);
  });

  it('skips photo scan when onDeviceFaceMatch flag is false and matches above threshold when enabled', async () => {
    await grantFaceMatchConsent(db);
    await importFriendFaceQr(
      buildFaceIdQrUri({ displayName: 'Meera', embedding: [1, 0, 0] }),
      db,
    );

    const detectMock = jest.fn(async (uri: string) => {
      if (uri.includes('friend')) {
        return [{ boundingBox: { x: 0, y: 0, width: 10, height: 10 }, embedding: [0.95, 0.312, 0], confidence: 0.99 }];
      }
      return [{ boundingBox: { x: 0, y: 0, width: 10, height: 10 }, embedding: [0, 1, 0], confidence: 0.99 }];
    });

    setFaceMatchProviderForTesting({
      isAvailable: () => true,
      extractFaceEmbedding: async () => [1, 0, 0],
      detectFacesInPhoto: detectMock,
      cosineSimilarity: (a, b) => a.reduce((s, v, i) => s + v * (b[i] ?? 0), 0),
    });

    // Flag disabled by default -> never scans
    expect(await scanPhotosForFaceContacts({ db })).toEqual([]);
    expect(detectMock).not.toHaveBeenCalled();

    // Enable in __DEV__
    setDevFeatureOverride('onDeviceFaceMatch', true);
    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([
      {
        id: 'mem-1',
        date: '2026-10-12',
        summary: 'Goa trip',
        mood: 'happy',
        title: null,
        prompt_text: null,
        prompt_id: null,
        tags_json: '[]',
        is_starred: 0,
        writing_font: null,
        drawing_json: null,
        created_at: '2026-10-12T10:00:00Z',
        updated_at: '2026-10-12T10:00:00Z',
      },
      {
        id: 'mem-sealed',
        date: '2026-10-13',
        summary: 'Sealed capsule',
        mood: 'calm',
        title: null,
        prompt_text: null,
        prompt_id: null,
        tags_json: '[]',
        is_starred: 0,
        writing_font: null,
        drawing_json: null,
        created_at: '2026-10-13T10:00:00Z',
        updated_at: '2026-10-13T10:00:00Z',
      },
    ] as any);

    jest.spyOn(localMemoryRepository, 'getAllItems').mockResolvedValue([
      {
        id: 'item-hit',
        memory_id: 'mem-1',
        item_type: 'photo',
        media_path: 'file:///media/friend_goa.jpg',
        created_at: '2026-10-12T10:05:00Z',
      },
      {
        id: 'item-miss',
        memory_id: 'mem-1',
        item_type: 'photo',
        media_path: 'file:///media/sunset.jpg',
        created_at: '2026-10-12T10:06:00Z',
      },
      {
        id: 'item-sealed',
        memory_id: 'mem-sealed',
        item_type: 'photo',
        media_path: 'file:///media/friend_sealed.jpg',
        created_at: '2026-10-13T10:06:00Z',
      },
    ] as any);

    jest.spyOn(capsulesRepository, 'getSealedMemoryIds').mockResolvedValue(new Set(['mem-sealed']));

    const hits = await scanPhotosForFaceContacts({ db, threshold: 0.65 });
    expect(hits).toHaveLength(1);
    expect(hits[0].mediaUri).toBe('file:///media/friend_goa.jpg');
    expect(hits[0].contactName).toBe('Meera');
    expect(hits[0].similarity).toBeGreaterThanOrEqual(0.65);

    const stored = await getStoredFaceMatchResults(db);
    expect(stored).toHaveLength(1);

    // Explicit relay upload on user confirmation
    const uploadSpy = jest
      .spyOn(sharedTripsService, 'uploadPhotoToSharedTrip')
      .mockResolvedValue({ transfer_id: 'tr-1' } as any);
    const sent = await sendMatchedPhotosToTrip(
      { groupId: 'grp-goa', mediaUris: ['file:///media/friend_goa.jpg', 'file:///media/friend_goa.jpg'] },
      db,
    );
    expect(sent.uploadedCount).toBe(1);
    expect(uploadSpy).toHaveBeenCalledTimes(1);

    // Wipes all face data
    const wiped = await deleteAllFaceMatchData(db);
    expect(wiped.deletedContacts).toBe(1);
    expect(await listFaceContacts(db)).toEqual([]);
    expect(await hasFaceMatchConsent(db)).toBe(false);
    expect(await getStoredFaceMatchResults(db)).toEqual([]);
  });

  it('ignores face_match background jobs when flag is disabled and runs them when enabled', async () => {
    registerDefaultBackgroundJobs();

    // Flag is false -> enqueue is ignored cleanly without creating a pending job
    const skipped = await backgroundJobQueue.enqueue({
      jobType: 'face_match',
      entityId: 'scan-1',
      payload: { startDate: '2026-10-01' },
    });
    expect(skipped.status).toBe('done');
    expect(skipped.error_message).toContain('disabled');

    // Flag enabled -> background worker executes handler
    setDevFeatureOverride('onDeviceFaceMatch', true);
    const handlerMock = jest.fn(async () => undefined);
    backgroundJobQueue.registerHandler('face_match', handlerMock);

    await backgroundJobQueue.enqueue({
      jobType: 'face_match',
      entityId: 'scan-2',
      payload: { startDate: '2026-10-01' },
    });
    const processed = await backgroundJobQueue.processNextBatch(5);
    expect(processed).toBeGreaterThanOrEqual(1);
    expect(handlerMock).toHaveBeenCalledTimes(1);
  });

  it('renders FaceMatchScreen behind consent card and review tray when enabled in dev', async () => {
    setDevFeatureOverride('onDeviceFaceMatch', true);

    const screen = await render(
      <ThemeProvider>
        <FaceMatchScreen />
      </ThemeProvider>,
    );

    expect(await screen.findByText('Private On-Device Consent')).toBeTruthy();
    expect(screen.getByText(FACE_MATCH_CONSENT_COPY)).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Accept privacy notice and enable face matching'));

    await waitFor(() => {
      expect(screen.getByText('1. Your Temporary Face-ID QR')).toBeTruthy();
      expect(screen.getByText(/2\. Add Friend's Face-ID/)).toBeTruthy();
      expect(screen.getByText('3. Scan & Review Matched Photos')).toBeTruthy();
    });

    await fireEvent.press(screen.getByLabelText('Delete All Face-Match Data'));
    await waitFor(() => {
      expect(screen.getByText('Private On-Device Consent')).toBeTruthy();
    });
  });
});
