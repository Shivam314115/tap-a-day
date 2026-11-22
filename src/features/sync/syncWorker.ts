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

export interface SyncWorkerOptions {
  syncQueueRepo?: SyncQueueRepository;
  localMemoryRepo?: LocalMemoryRepository;
  networkService?: INetworkService;
  supabaseClient?: typeof supabase;
  maxRetries?: number;
}

export type SyncStatusListener = (isSyncing: boolean) => void;

export class SyncWorker {
  private syncQueueRepo: SyncQueueRepository;
  private localMemoryRepo: LocalMemoryRepository;
  private networkService: INetworkService;
  private supabaseClient: typeof supabase;
  private maxRetries: number;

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
  }

  start(): void {
    if (this.isStarted) return;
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

        if (!ownerId || ownerId === 'offline_user') {
          // Without an authenticated session or valid owner, item remains safely queued locally
          return;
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

        if (!authorId || authorId === 'offline_user') {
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

  getLastSyncAt(): Date | null {
    return this.lastSyncAt;
  }
}

export const syncWorker = new SyncWorker();
