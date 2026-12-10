/**
 * Interface-only contract for future optional cloud synchronization.
 * No concrete implementation is provided under the local-only architecture.
 */
export interface SyncStatusSnapshot {
  isConfigured: boolean;
  lastSyncedAt: string | null;
  pendingCount: number;
}

export interface SyncProvider {
  readonly id: string;
  isEnabled(): boolean;
  getStatus(): Promise<SyncStatusSnapshot>;
  enqueueChange(entityType: string, entityId: string, operation: 'insert' | 'update' | 'delete'): Promise<void>;
  syncNow(): Promise<{ synced: number; failed: number }>;
}
