import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Sharing from 'expo-sharing';
import { organizationRepository } from '@/src/features/organization/organizationRepository';
import { localMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { capsulesRepository } from '@/src/features/retention/capsulesRepository';
import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import {
  assembleCollectionScrapbookPayload,
  generateAndShareCollectionScrapbook,
  getScrapbookServerConfig,
  saveScrapbookServerConfig,
} from '../collectionScrapbookService';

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
});
