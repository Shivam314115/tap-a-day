import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Sharing from 'expo-sharing';
import { ThemeProvider } from '@/src/theme';
import { localDb } from '@/src/platform/localDb';
import { organizationRepository } from '@/src/features/organization/organizationRepository';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { capsulesRepository } from '@/src/features/retention/capsulesRepository';
import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import {
  assembleCollectionScrapbookPayload,
  computePhotoOrientation,
  generateAndShareCollectionScrapbook,
  getScrapbookServerConfig,
  pickTopDominantSwatches,
  planCollectionScrapbook,
  renderCollectionScrapbook,
  saveScrapbookServerConfig,
  SCRAPBOOK_VIBE_PRESETS,
} from '../collectionScrapbookService';
import { ScrapbookStudioModal } from '../ScrapbookStudioModal';

describe('collectionScrapbookService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('assembles collection payload while excluding sealed time capsules and downscaling photos', async () => {
    jest.spyOn(organizationRepository, 'listCollections').mockResolvedValue([
      {
        id: 'col-1',
        name: 'Goa Trip',
        normalized_name: 'goa trip',
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
    ]);
    jest
      .spyOn(organizationRepository, 'getMemoryIdsForCollection')
      .mockResolvedValue(['m1', 'm2']);
    jest.spyOn(organizationRepository, 'getTagsForMemory').mockResolvedValue(['beach']);
    jest.spyOn(capsulesRepository, 'getSealedMemoryIds').mockResolvedValue(new Set(['m2']));
    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([
      {
        id: 'm1',
        owner_id: 'u1',
        date: '2026-12-10',
        title: 'Anjuna Sunset',
        mood: 'happy',
        is_highlight: true,
        sync_status: 'synced',
        created_at: '2026-12-10T18:00:00Z',
        updated_at: '2026-12-10T18:00:00Z',
      },
      {
        id: 'm2',
        owner_id: 'u1',
        date: '2026-12-11',
        title: 'Sealed Secret',
        mood: 'calm',
        is_highlight: false,
        sync_status: 'synced',
        created_at: '2026-12-11T18:00:00Z',
        updated_at: '2026-12-11T18:00:00Z',
      },
    ]);
    jest.spyOn(localMemoryRepository, 'getAllItems').mockResolvedValue([
      {
        id: 'i1',
        memory_id: 'm1',
        item_type: 'text',
        text_content: 'Best waves all year.',
        media_path: null,
        latitude: null,
        longitude: null,
        place_name: null,
        order_index: 0,
        sync_status: 'synced',
        created_at: '2026-12-10T18:00:00Z',
        updated_at: '2026-12-10T18:00:00Z',
      },
      {
        id: 'p1',
        memory_id: 'm1',
        item_type: 'photo',
        text_content: 'Sunset pier',
        media_path: 'file:///tmp/photo.jpg',
        latitude: null,
        longitude: null,
        place_name: null,
        order_index: 1,
        sync_status: 'synced',
        created_at: '2026-12-10T18:00:00Z',
        updated_at: '2026-12-10T18:00:00Z',
      },
    ]);
    jest
      .spyOn(ImageManipulator, 'manipulateAsync')
      .mockResolvedValue({ uri: 'file:///tmp/resized.jpg', width: 1024, height: 768 });
    jest.spyOn(FileSystem, 'readAsStringAsync').mockResolvedValue('QUJDRA==');

    const { payload } = await assembleCollectionScrapbookPayload('col-1');
    expect(payload.collection_name).toBe('Goa Trip');
    expect(payload.memories).toHaveLength(1);
    expect(payload.memories[0].id).toBe('m1');
    expect(payload.photos).toHaveLength(1);
    expect(payload.photos[0].base64_data).toBe('QUJDRA==');
  });

  it('posts payload to FastAPI scrapbook service when configured and shares returned PDF', async () => {
    jest.spyOn(organizationRepository, 'listCollections').mockResolvedValue([
      {
        id: 'col-1',
        name: 'Goa Trip',
        normalized_name: 'goa trip',
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
    ]);
    jest.spyOn(organizationRepository, 'getMemoryIdsForCollection').mockResolvedValue(['m1']);
    jest.spyOn(organizationRepository, 'getTagsForMemory').mockResolvedValue([]);
    jest.spyOn(capsulesRepository, 'getSealedMemoryIds').mockResolvedValue(new Set());
    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([
      {
        id: 'm1',
        owner_id: 'u1',
        date: '2026-12-10',
        title: 'Day 1',
        mood: 'happy',
        is_highlight: false,
        sync_status: 'synced',
        created_at: '2026-12-10T18:00:00Z',
        updated_at: '2026-12-10T18:00:00Z',
      },
    ]);
    jest.spyOn(localMemoryRepository, 'getAllItems').mockResolvedValue([]);
    jest.spyOn(FileSystem, 'writeAsStringAsync').mockResolvedValue(undefined);
    jest.spyOn(Sharing, 'isAvailableAsync').mockResolvedValue(true);
    jest.spyOn(Sharing, 'shareAsync').mockResolvedValue(undefined);

    const fakePdf = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52]); // %PDF-1.4
    const originalFetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => fakePdf.buffer,
    })) as any;

    try {
      const res = await generateAndShareCollectionScrapbook('col-1', {
        serviceUrl: 'https://scrapbook.example.com',
        apiToken: 'beta-key',
      });
      expect(res.engine).toBe('cloud_frontier');
      expect(res.memoryCount).toBe(1);
      expect(Sharing.shareAsync).toHaveBeenCalled();
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('throws a clean user-facing error when service endpoint is unconfigured', async () => {
    jest.spyOn(organizationRepository, 'listCollections').mockResolvedValue([
      {
        id: 'col-1',
        name: 'Goa Trip',
        normalized_name: 'goa trip',
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
    ]);
    jest.spyOn(organizationRepository, 'getMemoryIdsForCollection').mockResolvedValue(['m1']);
    jest.spyOn(organizationRepository, 'getTagsForMemory').mockResolvedValue([]);
    jest.spyOn(capsulesRepository, 'getSealedMemoryIds').mockResolvedValue(new Set());
    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([
      {
        id: 'm1',
        owner_id: 'u1',
        date: '2026-12-10',
        title: 'Day 1',
        mood: 'happy',
        is_highlight: false,
        sync_status: 'synced',
        created_at: '2026-12-10T18:00:00Z',
        updated_at: '2026-12-10T18:00:00Z',
      },
    ]);
    jest.spyOn(localMemoryRepository, 'getAllItems').mockResolvedValue([]);

    await expect(
      generateAndShareCollectionScrapbook('col-1', { serviceUrl: '' }),
    ).rejects.toThrow(/Bespoke Magazine service is currently unavailable/i);
  });

  it('persists Developer / Self-Hosted Server overrides locally in SQLite', async () => {
    const db = new InMemoryDatabase();
    await runLocalMigrations(db);

    await saveScrapbookServerConfig(
      {
        useCustomServer: true,
        customUrl: 'http://localhost:8080 ',
        customToken: ' dev-secret ',
      },
      db,
    );

    const loaded = await getScrapbookServerConfig(db);
    expect(loaded).toEqual({
      useCustomServer: true,
      customUrl: 'http://localhost:8080',
      customToken: 'dev-secret',
    });
  });

  it('computes photo orientation, ranks top 5 swatches from local_photo_colors, and supports two-step plan + render', async () => {
    expect(computePhotoOrientation(1600, 900)).toBe('landscape');
    expect(computePhotoOrientation(900, 1600)).toBe('portrait');
    expect(computePhotoOrientation(1000, 1000)).toBe('square');

    const h = String.fromCharCode(35);
    const ranked = pickTopDominantSwatches(
      [
        `${h}AA1122`,
        `${h}BB2233`,
        `${h}AA1122`,
        `${h}CC3344`,
        `${h}DD4455`,
        `${h}EE5566`,
        `${h}FF6677`,
        'invalid',
      ],
      5,
    );
    expect(ranked).toHaveLength(5);
    expect(ranked[0]).toBe(`${h}AA1122`);

    jest.spyOn(organizationRepository, 'listCollections').mockResolvedValue([
      {
        id: 'col-swatch',
        name: 'Autumn Walk',
        normalized_name: 'autumn walk',
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
    ]);
    jest.spyOn(organizationRepository, 'getMemoryIdsForCollection').mockResolvedValue(['m1']);
    jest.spyOn(organizationRepository, 'getTagsForMemory').mockResolvedValue(['walk']);
    jest.spyOn(capsulesRepository, 'getSealedMemoryIds').mockResolvedValue(new Set());
    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([
      {
        id: 'm1',
        owner_id: 'u1',
        date: '2026-12-12',
        title: 'Park',
        mood: 'calm',
        is_highlight: false,
        sync_status: 'synced',
        created_at: '2026-12-12T10:00:00Z',
        updated_at: '2026-12-12T10:00:00Z',
      },
    ]);
    jest.spyOn(localMemoryRepository, 'getAllItems').mockResolvedValue([
      {
        id: 'p-port',
        memory_id: 'm1',
        item_type: 'photo',
        text_content: 'Trees',
        media_path: 'file:///tmp/trees.jpg',
        latitude: null,
        longitude: null,
        place_name: null,
        order_index: 0,
        sync_status: 'synced',
        created_at: '2026-12-12T10:00:00Z',
        updated_at: '2026-12-12T10:00:00Z',
      },
    ]);
    jest.spyOn(localDb, 'getAllAsync').mockResolvedValue([
      { item_id: 'p-port', dominant_color: `${h}114422` },
      { item_id: 'p-extra', dominant_color: `${h}AA5511` },
    ] as any);
    jest
      .spyOn(ImageManipulator, 'manipulateAsync')
      .mockResolvedValue({ uri: 'file:///tmp/p_port.jpg', width: 720, height: 1080 });
    jest.spyOn(FileSystem, 'readAsStringAsync').mockResolvedValue('QUJDRA==');
    jest.spyOn(FileSystem, 'writeAsStringAsync').mockResolvedValue(undefined);
    jest.spyOn(Sharing, 'isAvailableAsync').mockResolvedValue(true);
    jest.spyOn(Sharing, 'shareAsync').mockResolvedValue(undefined);

    const { payload } = await assembleCollectionScrapbookPayload('col-swatch');
    expect(payload.photos[0].width).toBe(720);
    expect(payload.photos[0].height).toBe(1080);
    expect(payload.photos[0].orientation).toBe('portrait');
    expect(payload.dominant_swatches).toContain(`${h}114422`);

    const fakePdf = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52]);
    const originalFetch = global.fetch;
    const calls: string[] = [];
    global.fetch = jest.fn(async (url: string) => {
      calls.push(url);
      if (url.endsWith('/v1/scrapbook/plan')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            engine: 'frontier:gemini-3.5-flash-lite',
            art_direction: {
              cover: { masthead_top: 'AUTUMN WALK', edition_stamp: 'ISSUE ONE' },
              spreads: [
                { kind: 'editorial_collage', headline: 'PART 1', pull_quote: 'Warm leaves.' },
                { kind: 'quiet_feature', headline: 'PAUSE', pull_quote: 'Stillness.' },
              ],
              photo_captions: { 'p-port': 'Under golden trees' },
            },
          }),
        } as any;
      }
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => fakePdf.buffer,
      } as any;
    }) as any;

    try {
      const plan = await planCollectionScrapbook('col-swatch', {
        serviceUrl: 'https://scrapbook.example.com',
        styleHint: SCRAPBOOK_VIBE_PRESETS[0].hint,
      });
      expect(calls[0]).toBe('https://scrapbook.example.com/v1/scrapbook/plan');
      expect(plan.artDirection.cover?.masthead_top).toBe('AUTUMN WALK');

      const renderRes = await renderCollectionScrapbook(plan.payload, plan.artDirection, {
        serviceUrl: 'https://scrapbook.example.com',
        printBleed: true,
      });
      expect(calls[1]).toBe('https://scrapbook.example.com/v1/scrapbook/render');
      expect(renderRes.engine).toBe('cloud_frontier');
      expect(Sharing.shareAsync).toHaveBeenCalled();
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('renders ScrapbookStudioModal with 5 Vibe Presets and advances to Two-Step Review flow', async () => {
    const col = {
      id: 'col-ui',
      name: 'Beach Days',
      normalized_name: 'beach days',
      memory_count: 2,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    };
    jest.spyOn(organizationRepository, 'listCollections').mockResolvedValue([col]);
    jest.spyOn(organizationRepository, 'getMemoryIdsForCollection').mockResolvedValue(['m1']);
    jest.spyOn(organizationRepository, 'getTagsForMemory').mockResolvedValue([]);
    jest.spyOn(capsulesRepository, 'getSealedMemoryIds').mockResolvedValue(new Set());
    jest.spyOn(localMemoryRepository, 'getAllMemories').mockResolvedValue([
      {
        id: 'm1',
        owner_id: 'u1',
        date: '2026-12-12',
        title: 'Coastline',
        mood: 'happy',
        is_highlight: false,
        sync_status: 'synced',
        created_at: '2026-12-12T10:00:00Z',
        updated_at: '2026-12-12T10:00:00Z',
      },
    ]);
    jest.spyOn(localMemoryRepository, 'getAllItems').mockResolvedValue([]);
    jest.spyOn(localDb, 'getFirstAsync').mockResolvedValue({
      value: JSON.stringify({
        useCustomServer: true,
        customUrl: 'https://scrapbook.example.com',
        customToken: '',
      }),
    } as any);
    jest.spyOn(FileSystem, 'writeAsStringAsync').mockResolvedValue(undefined);
    jest.spyOn(Sharing, 'isAvailableAsync').mockResolvedValue(true);
    jest.spyOn(Sharing, 'shareAsync').mockResolvedValue(undefined);

    const fakePdf = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52]);
    const originalFetch = global.fetch;
    global.fetch = jest.fn(async (url: string) => {
      if (url.endsWith('/v1/scrapbook/plan')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            engine: 'deterministic',
            art_direction: {
              cover: { masthead_top: 'BEACH DAYS', edition_stamp: 'ISSUE ONE' },
              spreads: [
                { kind: 'editorial_collage', headline: 'FIRST', pull_quote: 'Waves.' },
                { kind: 'quiet_feature', headline: 'SECOND', pull_quote: 'Breeze.' },
              ],
            },
          }),
        } as any;
      }
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => fakePdf.buffer,
      } as any;
    }) as any;

    try {
      const onClose = jest.fn();
      const { getByLabelText, getByText } = await render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(ScrapbookStudioModal, { collection: col, onClose }),
        ),
      );

      for (const preset of SCRAPBOOK_VIBE_PRESETS) {
        expect(getByLabelText(`Vibe preset ${preset.label}`)).toBeTruthy();
      }

      await fireEvent.press(getByLabelText('Vibe preset Indie Vinyl'));
      expect(getByLabelText('Magazine style hint').props.value).toBe(
        SCRAPBOOK_VIBE_PRESETS[0].hint,
      );

      await fireEvent.press(getByLabelText('Design and review magazine spreads'));

      await waitFor(() => {
        expect(getByText('Review Magazine Draft')).toBeTruthy();
      });

      await fireEvent.changeText(getByLabelText('Cover headline'), 'MY COASTLINE');
      await fireEvent.press(getByLabelText('Move spread 2 up'));
      await fireEvent.press(getByLabelText('Include 3mm print bleed and crop marks'));
      await fireEvent.press(getByLabelText('Render Magazine PDF'));

      await waitFor(() => {
        expect(Sharing.shareAsync).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalled();
      });
    } finally {
      global.fetch = originalFetch;
    }
  });
});
