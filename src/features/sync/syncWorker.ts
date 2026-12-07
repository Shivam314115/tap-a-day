import { AppState, NativeEventSubscription } from 'react-native';
import { supabase } from '@/src/lib/supabase';
import { INetworkService, networkService } from '@/src/platform/network';
import {
  LocalMemoryRepository,
  localMemoryRepository,
} from '@/src/features/memories/localMemoryRepository';
import {
  SyncQueueRepository,
  syncQueueRepository,
  SyncQueueItem,
} from './syncQueueRepository';
import { isCloudSyncEnabled } from './cloudSyncConfig';

export interface SyncWorkerOptions {
  syncQueueRepo?: SyncQueueRepository;
  localMemoryRepo?: LocalMemoryRepository;
  networkService?: INetworkService;
  supabaseClient?: typeof supabase;
  maxRetries?: number;
  cloudSyncEnabled?: boolean;
}

export type SyncStatusListener = (isSyncing: boolean) => void;

export class SyncWorker {
  private syncQueueRepo: SyncQueueRepository;
  private localMemoryRepo: LocalMemoryRepository;
  private networkService: INetworkService;
  private supabaseClient: typeof supabase;
  private maxRetries: number;
  private cloudSyncEnabled: boolean;

  private isSyncing = false;
  private syncPending = false;
  private lastSyncAt: Date | null = null;
  private listeners = new Set<SyncStatusListener>();

  private appStateSubscription: NativeEventSubscription | null = null;
  private networkSubscription: (() => void) | null = null;
  private isStarted = false;

  constructor(options: SyncWorkerOptions = {}) {
    this.syncQueueRepo = options.syncQueueRepo ?? syncQueueRepository;
    this.localMemoryRepo = options.localMemoryRepo ?? localMemoryRepository;
    this.networkService = options.networkService ?? networkService;
    this.supabaseClient = options.supabaseClient ?? supabase;
    this.maxRetries = options.maxRetries ?? 5;
    this.cloudSyncEnabled = options.cloudSyncEnabled ?? isCloudSyncEnabled();
  }

  start(): void {
    if (!this.cloudSyncEnabled || this.isStarted) return;
    this.isStarted = true;

    // Trigger sync on app resume
    this.appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void this.triggerSync();
      }
    });

    // Trigger sync when network becomes available
    this.networkSubscription = this.networkService.onNetworkChange((status) => {
      if (status.isConnected && status.isInternetReachable !== false) {
        void this.triggerSync();
      }
    });

    // Initial sync trigger on start
    void this.triggerSync();
  }

  stop(): void {
    if (!this.isStarted) return;
    this.isStarted = false;

    if (this.appStateSubscription) {
      this.appStateSubscription.remove();
      this.appStateSubscription = null;
    }

    if (this.networkSubscription) {
      this.networkSubscription();
      this.networkSubscription = null;
    }
  }

  async triggerSync(): Promise<void> {
    if (!this.cloudSyncEnabled) {
      return;
    }

    if (this.isSyncing) {
      this.syncPending = true;
      return;
    }

    this.setSyncing(true);

    try {
      // Check connectivity before attempting sync
      const netStatus = await this.networkService.getNetworkStatus();
      if (!netStatus.isConnected || netStatus.isInternetReachable === false) {
        return;
      }

      await this.processQueue();
      await this.pullFromRemote();
      this.lastSyncAt = new Date();
    } catch {
      // Top-level catch to prevent unhandled rejections during background sync
    } finally {
      this.setSyncing(false);
      if (this.syncPending) {
        this.syncPending = false;
        // Schedule next round
        void this.triggerSync();
      }
    }
  }

  private async processQueue(): Promise<void> {
    const batchSize = 20;
    const attemptedIds = new Set<number>();

    while (true) {
      const items = await this.syncQueueRepo.peekQueue(batchSize);
      const unattempted = items.filter((item) => !attemptedIds.has(item.id));
      if (unattempted.length === 0) {
        break;
      }

      let hadNetworkFailure = false;

      for (const item of unattempted) {
        attemptedIds.add(item.id);

        if (item.attempts >= this.maxRetries) {
          // Exceeded retry count; skip to prevent blocking the rest of the queue
          continue;
        }

        try {
          await this.syncItem(item);
          await this.syncQueueRepo.dequeue(item.id);
        } catch (err: any) {
          const errorMessage = err?.message || String(err);
          await this.syncQueueRepo.markFailed(item.id, errorMessage);

          if (this.isNetworkError(err)) {
            hadNetworkFailure = true;
            break;
          }
        }
      }

      // If network failed during batch, stop processing until next trigger
      if (hadNetworkFailure) {
        break;
      }
    }
  }

  private async syncItem(item: SyncQueueItem): Promise<void> {
    const payload = JSON.parse(item.payload);
    let currentUserId: string | null = null;
    try {
      if (this.supabaseClient?.auth?.getUser) {
        const { data: userData } = await this.supabaseClient.auth.getUser();
        currentUserId = userData?.user?.id ?? null;
      }
    } catch {
      currentUserId = null;
    }

    if (item.entity_type === 'memory') {
      if (item.operation === 'insert' || item.operation === 'update') {
        const ownerId =
          payload.owner_id && payload.owner_id !== 'offline_user'
            ? payload.owner_id
            : currentUserId;

        if (!ownerId || ownerId === 'offline_user' || ownerId === 'local_user') {
          throw new Error('Cloud sync deferred: no authenticated cloud owner.');
        }

        const memoryRow = {
          id: payload.id,
          owner_id: ownerId,
          memory_date: payload.date || payload.memory_date,
          title: payload.title ?? null,
          mood: payload.mood ?? null,
          is_highlight: Boolean(payload.is_highlight),
          place_name: payload.place_name ?? null,
          lat: payload.latitude ?? payload.lat ?? null,
          lng: payload.longitude ?? payload.lng ?? null,
          visibility: payload.visibility || 'only_me',
          updated_at: payload.updated_at || new Date().toISOString(),
        };

        const { error } = await this.supabaseClient.from('memories').upsert(memoryRow);
        if (error) throw error;

        await this.localMemoryRepo.updateMemorySyncStatus(payload.id, 'synced');
      } else if (item.operation === 'delete') {
        const { error } = await this.supabaseClient.from('memories').delete().eq('id', payload.id);
        if (error) throw error;
      }
    } else if (item.entity_type === 'memory_item') {
      if (item.operation === 'insert' || item.operation === 'update') {
        // Ensure parent memory exists in Supabase before attaching items
        const parentMem = await this.localMemoryRepo.getMemoryById(payload.memory_id);
        if (parentMem) {
          const parentOwnerId =
            parentMem.owner_id && parentMem.owner_id !== 'offline_user'
              ? parentMem.owner_id
              : currentUserId;

          if (parentOwnerId && parentOwnerId !== 'offline_user') {
            await this.supabaseClient.from('memories').upsert({
              id: parentMem.id,
              owner_id: parentOwnerId,
              memory_date: parentMem.date,
              title: parentMem.title ?? null,
              mood: parentMem.mood ?? null,
              is_highlight: Boolean(parentMem.is_highlight),
              place_name: parentMem.place_name ?? null,
              lat: parentMem.latitude ?? null,
              lng: parentMem.longitude ?? null,
              visibility: 'only_me',
              updated_at: parentMem.updated_at || new Date().toISOString(),
            });
          }
        }

        const authorId =
          payload.author_id && payload.author_id !== 'offline_user'
            ? payload.author_id
            : currentUserId;

        if (!authorId || authorId === 'offline_user' || authorId === 'local_user') {
          throw new Error('Cloud sync deferred: no authenticated cloud author.');
        }

        // Skip legacy local-only place items if remote enum excludes 'place'
        const itemType = payload.item_type || payload.type;
        if (itemType === 'place') {
          return;
        }

        const itemRow = {
          id: payload.id,
          memory_id: payload.memory_id,
          author_id: authorId,
          type: payload.item_type || payload.type,
          body: payload.text_content ?? payload.body ?? null,
          storage_path: payload.media_path ?? payload.storage_path ?? null,
          caption: payload.caption ?? null,
          duration_sec: payload.duration_sec ?? null,
          size_bytes: payload.size_bytes ?? 0,
          sort_order: payload.order_index ?? payload.sort_order ?? 0,
          updated_at: payload.updated_at || new Date().toISOString(),
        };

        const { error } = await this.supabaseClient.from('memory_items').upsert(itemRow);
        if (error) throw error;

        await this.localMemoryRepo.updateItemSyncStatus(payload.id, 'synced');
      } else if (item.operation === 'delete') {
        const { error } = await this.supabaseClient.from('memory_items').delete().eq('id', payload.id);
        if (error) throw error;
      }
    }
  }

  private isNetworkError(err: any): boolean {
    const msg = (err?.message || '').toLowerCase();
    return (
      msg.includes('network') ||
      msg.includes('fetch') ||
      msg.includes('timeout') ||
      msg.includes('offline') ||
      msg.includes('abort') ||
      err?.status === 0
    );
  }

  private setSyncing(status: boolean): void {
    this.isSyncing = status;
    this.notifyListeners();
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.isSyncing);
      } catch {
        // Ignore listener errors
      }
    }
  }

  subscribe(listener: SyncStatusListener): () => void {
    this.listeners.add(listener);
    listener(this.isSyncing);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getIsSyncing(): boolean {
    return this.isSyncing;
  }

  /**
   * Pulls all memories and memory_items for the authenticated user from Supabase
   * and saves them into local SQLite, guaranteeing persistence across sign out and sign in.
   */
  async pullFromRemote(userId?: string): Promise<{ memoriesCount: number; itemsCount: number }> {
    try {
      let currentUserId = userId;
      if (!currentUserId && this.supabaseClient?.auth?.getUser) {
        try {
          const authData = await this.supabaseClient.auth.getUser();
          currentUserId = authData?.data?.user?.id;
        } catch {
          // Ignore auth lookup errors
        }
      }

      if (!currentUserId || currentUserId === 'offline_user') {
        return { memoriesCount: 0, itemsCount: 0 };
      }

      const memBuilder = this.supabaseClient?.from?.('memories');
      if (!memBuilder?.select) {
        return { memoriesCount: 0, itemsCount: 0 };
      }

      // 1. Fetch remote memories for current user
      const { data: remoteMemories, error: memErr } = await memBuilder
        .select('*')
        .eq('owner_id', currentUserId);

      if (memErr) {
        return { memoriesCount: 0, itemsCount: 0 };
      }

      let memoriesCount = 0;
      if (Array.isArray(remoteMemories)) {
        for (const rm of remoteMemories) {
          const existingLocal = await this.localMemoryRepo.getMemoryById(rm.id);
          if (
            existingLocal &&
            existingLocal.sync_status !== 'synced' &&
            existingLocal.updated_at > rm.updated_at
          ) {
            continue;
          }
          await this.localMemoryRepo.saveMemory({
            id: rm.id,
            owner_id: rm.owner_id,
            date: rm.memory_date,
            title: rm.title ?? null,
            mood: rm.mood ?? null,
            place_name: rm.place_name ?? null,
            latitude: rm.lat ?? null,
            longitude: rm.lng ?? null,
            is_highlight: Boolean(rm.is_highlight),
            sync_status: 'synced',
            created_at: rm.created_at,
            updated_at: rm.updated_at,
          });
          memoriesCount++;
        }
      }

      // 2. Fetch remote memory_items for current user
      const itemsBuilder = this.supabaseClient?.from?.('memory_items');
      if (!itemsBuilder?.select) {
        return { memoriesCount, itemsCount: 0 };
      }

      const { data: remoteItems, error: itemsErr } = await itemsBuilder
        .select('*')
        .eq('author_id', currentUserId);

      if (itemsErr) {
        return { memoriesCount, itemsCount: 0 };
      }

      let itemsCount = 0;
      if (Array.isArray(remoteItems)) {
        for (const ri of remoteItems) {
          await this.localMemoryRepo.saveItem({
            id: ri.id,
            memory_id: ri.memory_id,
            item_type: ri.type,
            text_content: ri.body ?? null,
            media_path: ri.storage_path ?? null,
            latitude: null,
            longitude: null,
            place_name: null,
            duration_sec: ri.duration_sec ?? null,
            order_index: ri.sort_order ?? 0,
            sync_status: 'synced',
            created_at: ri.created_at,
            updated_at: ri.updated_at,
          });
          itemsCount++;
        }
      }

      return { memoriesCount, itemsCount };
    } catch {
      return { memoriesCount: 0, itemsCount: 0 };
    }
  }

  getLastSyncAt(): Date | null {
    return this.lastSyncAt;
  }
}

export const syncWorker = new SyncWorker();
