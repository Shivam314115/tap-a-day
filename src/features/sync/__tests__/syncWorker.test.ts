import { AppState } from 'react-native';
import { SyncWorker } from '../syncWorker';
import { SyncQueueRepository } from '../syncQueueRepository';
import { LocalMemoryRepository } from '@/src/features/memories/localMemoryRepository';
import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { INetworkService, NetworkStatus } from '@/src/platform/network';

describe('SyncWorker', () => {
  let db: InMemoryDatabase;
  let syncQueueRepo: SyncQueueRepository;
  let localMemoryRepo: LocalMemoryRepository;
  let mockNetworkService: INetworkService;
  let networkListener: ((status: NetworkStatus) => void) | null = null;
  let networkState: NetworkStatus = { isConnected: true, isInternetReachable: true };

  let mockSupabaseUpsert: jest.Mock;
  let mockSupabaseDelete: jest.Mock;
  let mockSupabaseEq: jest.Mock;
  let mockSupabaseClient: any;

  beforeEach(async () => {
    db = new InMemoryDatabase();
    await runLocalMigrations(db);
    syncQueueRepo = new SyncQueueRepository(db);
    localMemoryRepo = new LocalMemoryRepository(db);

    networkState = { isConnected: true, isInternetReachable: true };
    mockNetworkService = {
      getNetworkStatus: jest.fn(async () => networkState),
      onNetworkChange: jest.fn((listener) => {
        networkListener = listener;
        return () => {
          networkListener = null;
        };
      }),
    };

    mockSupabaseUpsert = jest.fn().mockResolvedValue({ data: null, error: null });
    mockSupabaseEq = jest.fn().mockResolvedValue({ data: null, error: null });
    mockSupabaseDelete = jest.fn().mockReturnValue({ eq: mockSupabaseEq });

    mockSupabaseClient = {
      from: jest.fn((table: string) => ({
        upsert: mockSupabaseUpsert,
        delete: mockSupabaseDelete,
      })),
    };
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('does nothing when offline', async () => {
    networkState = { isConnected: false, isInternetReachable: false };

    await syncQueueRepo.enqueue({
      entity_type: 'memory',
      entity_id: 'mem-1',
      operation: 'insert',
      payload: JSON.stringify({
        id: 'mem-1',
        owner_id: 'user-1',
        date: '2026-11-22',
        title: 'Offline memory',
      }),
    });

    const worker = new SyncWorker({
      syncQueueRepo,
      localMemoryRepo,
      networkService: mockNetworkService,
      supabaseClient: mockSupabaseClient,
    });

    await worker.triggerSync();

    expect(mockSupabaseClient.from).not.toHaveBeenCalled();
    const count = await syncQueueRepo.getQueueLength();
    expect(count).toBe(1);
  });

  it('syncs memory insert and marks local memory synced', async () => {
    await localMemoryRepo.saveMemory({
      id: 'mem-1',
      owner_id: 'user-1',
      date: '2026-11-22',
      title: 'Offline memory',
      mood: 'calm',
      is_highlight: false,
      sync_status: 'pending_insert',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    await syncQueueRepo.enqueue({
      entity_type: 'memory',
      entity_id: 'mem-1',
      operation: 'insert',
      payload: JSON.stringify({
        id: 'mem-1',
        owner_id: 'user-1',
        date: '2026-11-22',
        title: 'Offline memory',
        mood: 'calm',
        is_highlight: false,
      }),
    });

    const worker = new SyncWorker({
      syncQueueRepo,
      localMemoryRepo,
      networkService: mockNetworkService,
      supabaseClient: mockSupabaseClient,
    });

    await worker.triggerSync();

    expect(mockSupabaseClient.from).toHaveBeenCalledWith('memories');
    expect(mockSupabaseUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'mem-1',
        owner_id: 'user-1',
        memory_date: '2026-11-22',
        title: 'Offline memory',
        mood: 'calm',
      }),
    );

    // Queue item should be dequeued
    const count = await syncQueueRepo.getQueueLength();
    expect(count).toBe(0);

    // Local memory should be marked synced
    const local = await localMemoryRepo.getMemoryById('mem-1');
    expect(local?.sync_status).toBe('synced');
  });

  it('syncs memory delete operation', async () => {
    await syncQueueRepo.enqueue({
      entity_type: 'memory',
      entity_id: 'mem-1',
      operation: 'delete',
      payload: JSON.stringify({ id: 'mem-1' }),
    });

    const worker = new SyncWorker({
      syncQueueRepo,
      localMemoryRepo,
      networkService: mockNetworkService,
      supabaseClient: mockSupabaseClient,
    });

    await worker.triggerSync();

    expect(mockSupabaseClient.from).toHaveBeenCalledWith('memories');
    expect(mockSupabaseDelete).toHaveBeenCalled();
    expect(mockSupabaseEq).toHaveBeenCalledWith('id', 'mem-1');

    const count = await syncQueueRepo.getQueueLength();
    expect(count).toBe(0);
  });

  it('syncs memory_item insert and marks local item synced', async () => {
    await localMemoryRepo.saveItem({
      id: 'item-1',
      memory_id: 'mem-1',
      item_type: 'text',
      text_content: 'A peaceful moment',
      media_path: null,
      latitude: null,
      longitude: null,
      place_name: null,
      order_index: 0,
      sync_status: 'pending_insert',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    await syncQueueRepo.enqueue({
      entity_type: 'memory_item',
      entity_id: 'item-1',
      operation: 'insert',
      payload: JSON.stringify({
        id: 'item-1',
        memory_id: 'mem-1',
        author_id: 'user-1',
        item_type: 'text',
        text_content: 'A peaceful moment',
        order_index: 0,
      }),
    });

    const worker = new SyncWorker({
      syncQueueRepo,
      localMemoryRepo,
      networkService: mockNetworkService,
      supabaseClient: mockSupabaseClient,
    });

    await worker.triggerSync();

    expect(mockSupabaseClient.from).toHaveBeenCalledWith('memory_items');
    expect(mockSupabaseUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'item-1',
        memory_id: 'mem-1',
        author_id: 'user-1',
        type: 'text',
        body: 'A peaceful moment',
      }),
    );

    const count = await syncQueueRepo.getQueueLength();
    expect(count).toBe(0);

    const items = await localMemoryRepo.getItemsByMemoryId('mem-1');
    expect(items[0].sync_status).toBe('synced');
  });

  it('records failure and retries on errors', async () => {
    mockSupabaseUpsert.mockResolvedValueOnce({
      data: null,
      error: new Error('Postgres error'),
    });

    await syncQueueRepo.enqueue({
      entity_type: 'memory',
      entity_id: 'mem-fail',
      operation: 'insert',
      payload: JSON.stringify({ id: 'mem-fail', owner_id: 'user-1', date: '2026-11-22' }),
    });

    const worker = new SyncWorker({
      syncQueueRepo,
      localMemoryRepo,
      networkService: mockNetworkService,
      supabaseClient: mockSupabaseClient,
    });

    await worker.triggerSync();

    const items = await syncQueueRepo.peekQueue();
    expect(items.length).toBe(1);
    expect(items[0].attempts).toBe(1);
    expect(items[0].last_error).toContain('Postgres error');
  });

  it('skips items that exceeded maxRetries', async () => {
    const queueId = await syncQueueRepo.enqueue({
      entity_type: 'memory',
      entity_id: 'mem-poison',
      operation: 'insert',
      payload: JSON.stringify({ id: 'mem-poison', owner_id: 'user-1', date: '2026-11-22' }),
    });

    // Mark failed 5 times
    for (let i = 0; i < 5; i++) {
      await syncQueueRepo.markFailed(queueId, 'Fatal syntax error');
    }

    const worker = new SyncWorker({
      syncQueueRepo,
      localMemoryRepo,
      networkService: mockNetworkService,
      supabaseClient: mockSupabaseClient,
      maxRetries: 5,
    });

    await worker.triggerSync();

    // Supabase should not be called because item reached maxRetries
    expect(mockSupabaseClient.from).not.toHaveBeenCalled();
  });

  it('handles lifecycle triggers (start, resume, network change, stop)', async () => {
    const appStateListeners: ((state: string) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((event: string, handler: any) => {
      if (event === 'change') {
        appStateListeners.push(handler);
      }
      return { remove: jest.fn() } as any;
    });

    const worker = new SyncWorker({
      syncQueueRepo,
      localMemoryRepo,
      networkService: mockNetworkService,
      supabaseClient: mockSupabaseClient,
    });

    const syncSpy = jest.spyOn(worker, 'triggerSync');

    worker.start();
    // Initial start trigger
    expect(syncSpy).toHaveBeenCalledTimes(1);

    // AppState change to active
    appStateListeners.forEach((l) => l('active'));
    expect(syncSpy).toHaveBeenCalledTimes(2);

    // Network connectivity regained
    if (networkListener) {
      networkListener({ isConnected: true, isInternetReachable: true });
    }
    expect(syncSpy).toHaveBeenCalledTimes(3);

    worker.stop();
  });

  it('halts batch processing when a network error occurs', async () => {
    mockSupabaseUpsert
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce({ data: null, error: null });

    await syncQueueRepo.enqueue({
      entity_type: 'memory',
      entity_id: 'mem-net-1',
      operation: 'insert',
      payload: JSON.stringify({ id: 'mem-net-1', owner_id: 'user-1', date: '2026-11-20' }),
    });

    await syncQueueRepo.enqueue({
      entity_type: 'memory',
      entity_id: 'mem-net-2',
      operation: 'insert',
      payload: JSON.stringify({ id: 'mem-net-2', owner_id: 'user-1', date: '2026-11-21' }),
    });

    const worker = new SyncWorker({
      syncQueueRepo,
      localMemoryRepo,
      networkService: mockNetworkService,
      supabaseClient: mockSupabaseClient,
    });

    await worker.triggerSync();

    // The second item should not have been attempted in this run
    expect(mockSupabaseClient.from).toHaveBeenCalledTimes(1);

    const items = await syncQueueRepo.peekQueue();
    expect(items.length).toBe(2);
    expect(items[0].attempts).toBe(1);
    expect(items[1].attempts).toBe(0);
  });

  it('notifies subscribers and tracks sync status', async () => {
    const statuses: boolean[] = [];

    const worker = new SyncWorker({
      syncQueueRepo,
      localMemoryRepo,
      networkService: mockNetworkService,
      supabaseClient: mockSupabaseClient,
    });

    const unsubscribe = worker.subscribe((status) => {
      statuses.push(status);
    });

    expect(worker.getLastSyncAt()).toBeNull();

    await worker.triggerSync();

    expect(statuses).toEqual([false, true, false]);
    expect(worker.getIsSyncing()).toBe(false);
    expect(worker.getLastSyncAt()).not.toBeNull();

    unsubscribe();
  });
});
