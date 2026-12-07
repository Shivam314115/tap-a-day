import { PlanType } from '@/src/config/plans';

/**
 * Local-First Architecture Flag:
 * Media & journal persistence run 100% locally in SQLite + `tapaday_media/`.
 * Paid Cloud Sync Tier (`plus` / `family`) is reserved for future implementation.
 */
export const CLOUD_SYNC_IMPLEMENTED = false;

export type CloudTierStatus = 'local_only' | 'coming_soon' | 'active';

export interface ICloudSyncProvider {
  isEnabledForPlan(plan: PlanType): boolean;
  getTierStatus(): CloudTierStatus;
}

export function isCloudSyncEnabled(plan: PlanType = 'free'): boolean {
  if (!CLOUD_SYNC_IMPLEMENTED) {
    return false;
  }
  return plan === 'plus' || plan === 'family';
}

export function getCloudTierStatus(): CloudTierStatus {
  return CLOUD_SYNC_IMPLEMENTED ? 'active' : 'coming_soon';
}
