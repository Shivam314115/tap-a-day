import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '@/src/theme';
import {
  clearDevFeatureOverrides,
  FEATURES,
  isFeatureEnabled,
} from '@/src/config/features';
import {
  backgroundJobQueue,
  registerDefaultBackgroundJobs,
} from '@/src/features/background';
import { localDb } from '@/src/platform/localDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { organizationRepository } from '@/src/features/organization/organizationRepository';
import { profileRepository } from '@/src/features/profile';
import { syncQueueRepository } from '@/src/features/sync/syncQueueRepository';
import { inboxRepository } from '@/src/features/capture';
import HomeScreen from '@/app/(tabs)/home';
import SettingsTabScreen from '@/app/(tabs)/settings';
import CollectionsScreen from '@/app/collections';

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactMod = require('react');
  return {
    useRouter: () => ({
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
    }),
    useLocalSearchParams: () => ({}),
    useFocusEffect: (cb: () => void) => {
      ReactMod.useEffect(() => {
        cb();
      }, [cb]);
    },
  };
});

const FORBIDDEN_FACE_MATCH_STRINGS = [
  /On-Device Face Match/i,
  /Face Match/i,
  /Local QR embeddings/i,
  /Open On-Device Face Matching/i,
];

function assertNoFaceMatchElements(rendered: Awaited<ReturnType<typeof render>>) {
  for (const pattern of FORBIDDEN_FACE_MATCH_STRINGS) {
    expect(rendered.queryByText(pattern)).toBeNull();
    expect(rendered.queryByLabelText(pattern)).toBeNull();
  }
}

describe('Tester-Build Isolation Audit (v2 Phase 5)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await clearDevFeatureOverrides();
    await localDb.init();
    await runLocalMigrations(localDb);

    jest.spyOn(localMemoryRepository, 'getRecentMemories').mockResolvedValue([]);
    jest.spyOn(localMemoryRepository, 'getAllMemoryDates').mockResolvedValue([]);
    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([]);
    jest.spyOn(localMemoryRepository, 'getMemoryByDate').mockResolvedValue(null);
    jest.spyOn(organizationRepository, 'listCollections').mockResolvedValue([]);
    jest.spyOn(syncQueueRepository, 'enqueue').mockResolvedValue(1);
    jest.spyOn(inboxRepository, 'listPendingItems').mockResolvedValue([]);
    jest.spyOn(profileRepository, 'getProfile').mockResolvedValue({
      data: {
        id: 'local',
        display_name: 'Tester',
        interests: ['trips', 'daily_life'],
        timezone: 'UTC',
        lock_enabled: true,
        created_at: '2026-12-26T00:00:00.000Z',
        updated_at: '2026-12-26T00:00:00.000Z',
      },
      error: null,
    });
  });

  afterEach(async () => {
    await clearDevFeatureOverrides();
    jest.restoreAllMocks();
  });

  it('keeps onDeviceFaceMatch disabled while enabling sharedTripCapsules in FEATURES', () => {
    expect(FEATURES.sharedTripCapsules.enabled).toBe(true);
    expect(FEATURES.onDeviceFaceMatch.enabled).toBe(false);
    expect(isFeatureEnabled('sharedTripCapsules')).toBe(true);
    expect(isFeatureEnabled('onDeviceFaceMatch')).toBe(false);
  });

  it('renders zero Face Match UI elements on HomeScreen when disabled', async () => {
    const rendered = await render(
      <ThemeProvider>
        <HomeScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(rendered.getByText(/days remembered this year/i)).toBeTruthy();
    });

    assertNoFaceMatchElements(rendered);
  });

  it('renders Shared Trips and zero Face Match UI elements on Shelf (settings.tsx)', async () => {
    const rendered = await render(
      <ThemeProvider>
        <SettingsTabScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(rendered.getByText('Export Studio')).toBeTruthy();
      expect(rendered.getByText('Time Capsules')).toBeTruthy();
      expect(rendered.getByText('Shared Trips')).toBeTruthy();
    });

    assertNoFaceMatchElements(rendered);
  });

  it('renders zero Face Match UI elements on CollectionsScreen when disabled', async () => {
    const rendered = await render(
      <ThemeProvider>
        <CollectionsScreen />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(rendered.getByText('Collections')).toBeTruthy();
    });

    assertNoFaceMatchElements(rendered);
  });

  it('skips both newly enqueued and pre-existing face_match jobs when onDeviceFaceMatch is disabled', async () => {
    registerDefaultBackgroundJobs();
    const handlerMock = jest.fn(async () => undefined);
    backgroundJobQueue.registerHandler('face_match', handlerMock);

    // 1. Newly enqueued face_match job is immediately skipped cleanly
    const enqueued = await backgroundJobQueue.enqueue({
      jobType: 'face_match',
      entityId: 'audit-scan-1',
      payload: { startDate: '2026-12-01' },
    });
    expect(enqueued.status).toBe('done');
    expect(enqueued.error_message).toContain('disabled');

    // 2. Even a pre-existing queued DB row is skipped cleanly without invoking handler
    const now = new Date().toISOString();
    await localDb.runAsync(
      `INSERT INTO local_background_jobs (id, job_type, entity_id, payload_json, status, attempts, max_attempts, last_attempt_at, error_message, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'stale-face-job-1',
        'face_match',
        'audit-scan-2',
        '{}',
        'pending',
        0,
        3,
        null,
        null,
        now,
        now,
      ],
    );

    await backgroundJobQueue.processNextBatch(10);
    expect(handlerMock).not.toHaveBeenCalled();

    const row = await localDb.getFirstAsync<{ status: string; error_message: string }>(
      `SELECT status, error_message FROM local_background_jobs WHERE id = ?`,
      ['stale-face-job-1'],
    );
    expect(row?.status).toBe('done');
    expect(row?.error_message).toContain('disabled');
  });
});
