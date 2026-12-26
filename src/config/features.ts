import { ILocalDb, localDb } from '@/src/platform/localDb';

export type FeatureEntitlement = 'free' | 'plus';
export type EntitlementTier = 'free' | 'plus' | 'lifetime_local';

export interface FeatureFlagConfig {
  enabled: boolean;
  entitlement: FeatureEntitlement;
  description: string;
  freeLimit?: number;
  watermarkRemovableBy?: FeatureEntitlement;
  cloudRecurring?: boolean;
}

export const FEATURES = {
  // Phase 1 — Reliable Local AI
  smartFeatures: {
    enabled: true,
    entitlement: 'free',
    description: 'Master toggle for deterministic & optional on-device AI assistance',
  },
  localSlm: {
    enabled: false,
    entitlement: 'free',
    description: 'Optional RAM-gated on-device GGUF model inference',
  },

  // Phase 2 — Trust Fixes
  fullZipBackup: {
    enabled: true,
    entitlement: 'free',
    description: 'Full portable ZIP backup with media, hash manifest, and integrity check',
  },
  dayCanvasViewer: {
    enabled: true,
    entitlement: 'free',
    description: 'Read-only spatial canvas renderer on Day page with Page/List toggle',
  },
  voiceTranscription: {
    enabled: true,
    entitlement: 'free',
    description: 'Optional on-device voice transcription queue and editable transcripts',
  },
  cloudAccount: {
    enabled: false,
    entitlement: 'free',
    description: 'Controls visibility of dormant sign-up, sign-in, and OAuth routes',
  },

  // Phase 3 — Retention Features
  dayDraft: {
    enabled: true,
    entitlement: 'free',
    description: 'Evening local draft assembly from day photos and EXIF metadata',
  },
  echoes: {
    enabled: true,
    entitlement: 'free',
    description: 'On-this-day memories and FTS/TF-IDF related memories panel',
  },
  memoryRoulette: {
    enabled: false,
    entitlement: 'free',
    description: 'Random past day picker with photo and mood weighting',
  },
  timeCapsules: {
    enabled: true,
    entitlement: 'free',
    description: 'App-level sealed entries unlocked on a future date',
    freeLimit: 1,
  },
  patterns: {
    enabled: true,
    entitlement: 'plus',
    description: 'Cautious statistical correlations with sample-size threshold',
  },
  chapters: {
    enabled: true,
    entitlement: 'free',
    description: 'Named date ranges with extractive summary and places',
  },
  templatesAndFocus: {
    enabled: false,
    entitlement: 'free',
    description: 'Day templates and focus-session timer creating entry stubs',
  },
  pastYouLetters: {
    enabled: true,
    entitlement: 'free',
    description: 'Monthly letters composed strictly of exact prior-year quotes',
  },
  cringeOrProud: {
    enabled: false,
    entitlement: 'free',
    description: 'Reflective tally on entries at least two years old',
  },
  collectibleSeals: {
    enabled: true,
    entitlement: 'free',
    description: 'Milestone seals without loss states or streak penalties',
  },
  timeMapPings: {
    enabled: false,
    entitlement: 'plus',
    description: 'Opt-in local geofence reminders around frequent journal places',
  },

  // Phase 4 — Capture & Self-Expression
  shareSheetInbox: {
    enabled: true,
    entitlement: 'free',
    description: 'Local inbox for shared text, URLs, and images without network fetches',
  },
  screenshotInbox: {
    enabled: true,
    entitlement: 'free',
    description: 'Recent screenshot scanner with local OCR filing',
  },
  soundOfTheDay: {
    enabled: true,
    entitlement: 'free',
    description: '5-second ambient audio capture',
  },
  rantMode: {
    enabled: true,
    entitlement: 'free',
    description: 'Voice rant with deterministic cleanup, burn-after-reading, and support resources',
  },
  stickerCutouts: {
    enabled: true,
    entitlement: 'plus',
    description: 'Subject segmentation or manual crop stickers saved locally',
  },
  freehandDrawing: {
    enabled: true,
    entitlement: 'free',
    description: 'Vector ink drawing on canvas and read-only Day page',
  },
  aestheticPacks: {
    enabled: true,
    entitlement: 'plus',
    description: 'JSON theme manifest packs with local file import/export',
  },
  hiddenVaultDecoy: {
    enabled: true,
    entitlement: 'plus',
    description: 'Decoy PIN opening an isolated empty journal namespace',
  },

  // Phase 5 — Shareable Exports
  pageCards: {
    enabled: true,
    entitlement: 'free',
    description: '9:16 page card export with optional text blur',
    watermarkRemovableBy: 'plus',
  },
  photoDump: {
    enabled: true,
    entitlement: 'free',
    description: 'Up to 10 captioned slides exported locally',
  },
  receiptDay: {
    enabled: true,
    entitlement: 'free',
    description: 'Receipt-style day summary export template',
  },
  yearInColors: {
    enabled: true,
    entitlement: 'plus',
    description: 'On-device dominant color extraction poster',
  },
  memoryBookPdf: {
    enabled: true,
    entitlement: 'plus',
    description: 'Local A5 Memory Book PDF with year-in-review recap',
  },
  bespokeCollectionScrapbook: {
    enabled: true,
    entitlement: 'plus',
    cloudRecurring: true,
    description: 'Opt-in cloud frontier-AI bespoke magazine PDF generated from a selected collection',
  },

  // v2 Multiplayer & Biometric Matching
  sharedTripCapsules: {
    enabled: true,
    entitlement: 'free',
    description:
      'QR-joined temporary shared trip groups with E2EE ephemeral relay and shared magazine export',
  },
  onDeviceFaceMatch: {
    enabled: false,
    entitlement: 'plus',
    description:
      'Opt-in 100% on-device face matching via QR-exchanged embeddings with zero cloud face storage',
  },
} as const satisfies Record<string, FeatureFlagConfig>;

export type FeatureKey = keyof typeof FEATURES;

const KEY_DEV_V2_OVERRIDES = 'dev_v2_feature_overrides_v1';
let devFeatureOverrides: Partial<Record<FeatureKey, boolean>> = {};

export function isDevOverrideEnvironment(): boolean {
  return typeof __DEV__ !== 'undefined' && Boolean(__DEV__);
}

export function isBaseFeatureEnabled(key: FeatureKey): boolean {
  if (isDevOverrideEnvironment() && devFeatureOverrides[key] !== undefined) {
    return Boolean(devFeatureOverrides[key]);
  }
  return FEATURES[key].enabled;
}

export function getDevFeatureOverride(key: FeatureKey): boolean | undefined {
  if (!isDevOverrideEnvironment()) return undefined;
  return devFeatureOverrides[key];
}

export function setDevFeatureOverride(key: FeatureKey, enabled: boolean | undefined): void {
  if (!isDevOverrideEnvironment()) return;
  if (enabled === undefined) {
    delete devFeatureOverrides[key];
  } else {
    devFeatureOverrides[key] = enabled;
  }
}

export function clearDevFeatureOverrides(): void {
  devFeatureOverrides = {};
}

export async function loadDevFeatureOverrides(db: ILocalDb = localDb): Promise<void> {
  if (!isDevOverrideEnvironment()) return;
  try {
    const row = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM local_app_settings WHERE key = ?`,
      [KEY_DEV_V2_OVERRIDES],
    );
    if (row?.value) {
      const parsed = JSON.parse(row.value) as Record<string, unknown>;
      const next: Partial<Record<FeatureKey, boolean>> = {};
      for (const key of Object.keys(FEATURES) as FeatureKey[]) {
        if (typeof parsed[key] === 'boolean') {
          next[key] = parsed[key];
        }
      }
      devFeatureOverrides = next;
    }
  } catch {
    // Graceful fallback if local_app_settings is not ready
  }
}

export async function saveDevFeatureOverride(
  key: FeatureKey,
  enabled: boolean,
  db: ILocalDb = localDb,
): Promise<void> {
  if (!isDevOverrideEnvironment()) return;
  setDevFeatureOverride(key, enabled);
  try {
    await db.runAsync(
      `INSERT OR REPLACE INTO local_app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
      [KEY_DEV_V2_OVERRIDES, JSON.stringify(devFeatureOverrides), new Date().toISOString()],
    );
  } catch {
    // Keep in-memory override even if DB write fails in tests
  }
}

export function isCloudRecurringFeature(key: FeatureKey): boolean {
  const cfg = FEATURES[key] as FeatureFlagConfig;
  return Boolean(cfg.cloudRecurring);
}

export function isPaywallBypassed(): boolean {
  const devMode = typeof __DEV__ !== 'undefined' && Boolean(__DEV__);
  const envBypass =
    typeof process !== 'undefined' &&
    process.env?.EXPO_PUBLIC_BYPASS_PAYWALL === 'true';
  return devMode || envBypass;
}

export interface EntitlementProvider {
  hasEntitlement(tier: FeatureEntitlement): boolean;
  getActiveTier?(): EntitlementTier;
  isFeatureEnabled(key: FeatureKey): boolean;
}

export class PermissiveEntitlementProvider implements EntitlementProvider {
  hasEntitlement(_tier: FeatureEntitlement): boolean {
    return true;
  }

  getActiveTier(): EntitlementTier {
    return 'plus';
  }

  isFeatureEnabled(key: FeatureKey): boolean {
    return isBaseFeatureEnabled(key) && this.hasEntitlement(FEATURES[key].entitlement);
  }
}

let activeEntitlementProvider: EntitlementProvider = new PermissiveEntitlementProvider();

export function getEntitlementProvider(): EntitlementProvider {
  return activeEntitlementProvider;
}

export function setEntitlementProvider(provider: EntitlementProvider | null): void {
  activeEntitlementProvider = provider ?? new PermissiveEntitlementProvider();
}

export function isFeatureEnabled(key: FeatureKey): boolean {
  return activeEntitlementProvider.isFeatureEnabled(key);
}

export function canAccessEntitlement(tier: FeatureEntitlement): boolean {
  return activeEntitlementProvider.hasEntitlement(tier);
}

export function getActiveEntitlementTier(): EntitlementTier {
  if (typeof activeEntitlementProvider.getActiveTier === 'function') {
    return activeEntitlementProvider.getActiveTier();
  }
  return activeEntitlementProvider.hasEntitlement('plus') ? 'plus' : 'free';
}
