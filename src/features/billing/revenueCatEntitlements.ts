import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  EntitlementProvider,
  EntitlementTier,
  FeatureEntitlement,
  FeatureKey,
  FEATURES,
  isBaseFeatureEnabled,
  isCloudRecurringFeature,
  isPaywallBypassed,
  PermissiveEntitlementProvider,
  setEntitlementProvider,
} from '@/src/config/features';

export const REVENUECAT_ENTITLEMENT_PLUS_KEYS = ['plus', 'tapaday_plus', 'pro'] as const;
export const REVENUECAT_ENTITLEMENT_LIFETIME_KEYS = [
  'lifetime_local',
  'tapaday_lifetime_local',
  'lifetime',
] as const;

const BILLING_CACHE_KEY = '@tapaday_entitlement_tier_v1';

export type OfferingPlanId = 'plus_monthly' | 'plus_annual' | 'lifetime_local';

export interface PurchasesPackageLike {
  identifier: string;
  packageType?: string;
  product?: {
    identifier?: string;
    title?: string;
    description?: string;
    priceString?: string;
  };
}

export interface CustomerInfoLike {
  entitlements?: {
    active?: Record<string, unknown>;
  };
}

export interface PurchasesOfferingsLike {
  current?: {
    availablePackages?: PurchasesPackageLike[];
    monthly?: PurchasesPackageLike | null;
    annual?: PurchasesPackageLike | null;
    lifetime?: PurchasesPackageLike | null;
  } | null;
}

export interface PurchasesSdkLike {
  configure(config: { apiKey: string }): void;
  getOfferings(): Promise<PurchasesOfferingsLike>;
  purchasePackage(pkg: PurchasesPackageLike): Promise<{ customerInfo: CustomerInfoLike }>;
  restorePurchases(): Promise<CustomerInfoLike>;
  getCustomerInfo(): Promise<CustomerInfoLike>;
  addCustomerInfoUpdateListener?(listener: (info: CustomerInfoLike) => void): void;
}

export interface PaywallOfferingOption {
  id: OfferingPlanId;
  tier: EntitlementTier;
  title: string;
  subtitle: string;
  priceString: string;
  periodLabel: string;
  badge?: string;
  rcPackage: PurchasesPackageLike | null;
}

export const DEFAULT_PAYWALL_OFFERINGS: PaywallOfferingOption[] = [
  {
    id: 'plus_annual',
    tier: 'plus',
    title: 'Tap a Day Plus · Annual',
    subtitle: 'All on-device Plus features + cloud Bespoke AI Magazines',
    priceString: '$29.99 / yr',
    periodLabel: 'Save ~37% vs monthly',
    badge: 'Best Value',
    rcPackage: null,
  },
  {
    id: 'plus_monthly',
    tier: 'plus',
    title: 'Tap a Day Plus · Monthly',
    subtitle: 'Full access to Plus features and monthly Bespoke Magazines',
    priceString: '$3.99 / mo',
    periodLabel: 'Cancel anytime',
    rcPackage: null,
  },
  {
    id: 'lifetime_local',
    tier: 'lifetime_local',
    title: 'Lifetime Local Pass',
    subtitle: 'Permanent unlock for all on-device Plus tools (excludes cloud AI magazines)',
    priceString: '$59.99 once',
    periodLabel: 'Pay once · Keep forever',
    badge: 'Local-First',
    rcPackage: null,
  },
];

let purchasesSdkOverride: PurchasesSdkLike | null | undefined;
let sdkConfigured = false;
let listenerRegistered = false;

export function setPurchasesSdkForTesting(sdk: PurchasesSdkLike | null | undefined): void {
  purchasesSdkOverride = sdk;
  sdkConfigured = false;
  listenerRegistered = false;
}

export function isRevenueCatNativeAvailable(): boolean {
  if (purchasesSdkOverride !== undefined) {
    return purchasesSdkOverride !== null;
  }
  if (Platform.OS === 'web') return false;
  return Boolean((NativeModules as Record<string, unknown> | undefined)?.RNPurchases);
}

export function getPurchasesSdk(): PurchasesSdkLike | null {
  if (purchasesSdkOverride !== undefined) {
    return purchasesSdkOverride;
  }
  if (!isRevenueCatNativeAvailable()) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-purchases');
    const sdk = (mod?.default ?? mod) as PurchasesSdkLike | undefined;
    if (sdk && typeof sdk.configure === 'function') {
      return sdk;
    }
    return null;
  } catch {
    return null;
  }
}

export function getRevenueCatApiKey(): string {
  if (Platform.OS === 'ios') {
    return (process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '').trim();
  }
  return (process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '').trim();
}

export function mapCustomerInfoToTier(customerInfo: CustomerInfoLike | null | undefined): EntitlementTier {
  const active = customerInfo?.entitlements?.active ?? {};
  const activeKeys = new Set(Object.keys(active).map((k) => k.toLowerCase()));

  if (REVENUECAT_ENTITLEMENT_PLUS_KEYS.some((key) => activeKeys.has(key))) {
    return 'plus';
  }
  if (REVENUECAT_ENTITLEMENT_LIFETIME_KEYS.some((key) => activeKeys.has(key))) {
    return 'lifetime_local';
  }
  return 'free';
}

export function mapOfferingsToOptions(offerings: PurchasesOfferingsLike | null | undefined): PaywallOfferingOption[] {
  const current = offerings?.current;
  if (!current) {
    return DEFAULT_PAYWALL_OFFERINGS;
  }

  const allPackages = current.availablePackages ?? [];
  const findPackage = (
    direct: PurchasesPackageLike | null | undefined,
    matcher: (pkg: PurchasesPackageLike) => boolean,
  ): PurchasesPackageLike | null => {
    if (direct) return direct;
    return allPackages.find(matcher) ?? null;
  };

  const annualPkg = findPackage(current.annual, (pkg) =>
    /annual|year/i.test(`${pkg.identifier} ${pkg.packageType ?? ''}`),
  );
  const monthlyPkg = findPackage(current.monthly, (pkg) =>
    /month/i.test(`${pkg.identifier} ${pkg.packageType ?? ''}`),
  );
  const lifetimePkg = findPackage(current.lifetime, (pkg) =>
    /lifetime|local/i.test(`${pkg.identifier} ${pkg.packageType ?? ''}`),
  );

  return [
    {
      ...DEFAULT_PAYWALL_OFFERINGS[0],
      priceString: annualPkg?.product?.priceString
        ? `${annualPkg.product.priceString} / yr`
        : DEFAULT_PAYWALL_OFFERINGS[0].priceString,
      rcPackage: annualPkg,
    },
    {
      ...DEFAULT_PAYWALL_OFFERINGS[1],
      priceString: monthlyPkg?.product?.priceString
        ? `${monthlyPkg.product.priceString} / mo`
        : DEFAULT_PAYWALL_OFFERINGS[1].priceString,
      rcPackage: monthlyPkg,
    },
    {
      ...DEFAULT_PAYWALL_OFFERINGS[2],
      priceString: lifetimePkg?.product?.priceString
        ? `${lifetimePkg.product.priceString} once`
        : DEFAULT_PAYWALL_OFFERINGS[2].priceString,
      rcPackage: lifetimePkg,
    },
  ];
}

export interface EntitlementState {
  activeTier: EntitlementTier;
  offerings: PaywallOfferingOption[];
  isInitialized: boolean;
  isLoadingOfferings: boolean;
  isPurchasing: boolean;
  isRestoring: boolean;
  sdkAvailable: boolean;
  statusMessage: string | null;
  lastError: string | null;
  initializeBilling: () => Promise<void>;
  refreshCustomerInfo: () => Promise<void>;
  fetchOfferings: () => Promise<void>;
  purchasePlan: (planId: OfferingPlanId) => Promise<{ ok: boolean; cancelled?: boolean; message?: string }>;
  restorePurchases: () => Promise<{ ok: boolean; tier: EntitlementTier; message: string }>;
  setTierForTesting: (tier: EntitlementTier) => void;
  clearMessages: () => void;
}

async function persistTierCache(tier: EntitlementTier): Promise<void> {
  try {
    await AsyncStorage.setItem(BILLING_CACHE_KEY, tier);
  } catch {
    // Cache failure should never block billing updates
  }
}

export const useEntitlementStore = create<EntitlementState>((set, get) => ({
  activeTier: 'free',
  offerings: DEFAULT_PAYWALL_OFFERINGS,
  isInitialized: false,
  isLoadingOfferings: false,
  isPurchasing: false,
  isRestoring: false,
  sdkAvailable: false,
  statusMessage: null,
  lastError: null,

  setTierForTesting: (tier) => {
    set({ activeTier: tier });
  },

  clearMessages: () => {
    set({ statusMessage: null, lastError: null });
  },

  initializeBilling: async () => {
    try {
      const cached = await AsyncStorage.getItem(BILLING_CACHE_KEY);
      if (cached === 'plus' || cached === 'lifetime_local' || cached === 'free') {
        set({ activeTier: cached });
      }
    } catch {
      // Ignore cache read error
    }

    const sdk = getPurchasesSdk();
    const apiKey = getRevenueCatApiKey();
    if (!sdk || !apiKey) {
      set({
        isInitialized: true,
        sdkAvailable: false,
      });
      return;
    }

    try {
      if (!sdkConfigured) {
        sdk.configure({ apiKey });
        sdkConfigured = true;
      }
      if (!listenerRegistered && typeof sdk.addCustomerInfoUpdateListener === 'function') {
        sdk.addCustomerInfoUpdateListener((info) => {
          const nextTier = mapCustomerInfoToTier(info);
          set({ activeTier: nextTier });
          void persistTierCache(nextTier);
        });
        listenerRegistered = true;
      }

      set({ sdkAvailable: true, isInitialized: true });
      await Promise.all([get().refreshCustomerInfo(), get().fetchOfferings()]);
    } catch (err) {
      set({
        isInitialized: true,
        sdkAvailable: Boolean(sdk),
        lastError: err instanceof Error ? err.message : 'Unable to initialize purchases.',
      });
    }
  },

  refreshCustomerInfo: async () => {
    const sdk = getPurchasesSdk();
    if (!sdk || !sdkConfigured) return;
    try {
      const info = await sdk.getCustomerInfo();
      const nextTier = mapCustomerInfoToTier(info);
      set({ activeTier: nextTier, lastError: null });
      await persistTierCache(nextTier);
    } catch {
      // Retain cached offline entitlement if store refresh fails offline
    }
  },

  fetchOfferings: async () => {
    const sdk = getPurchasesSdk();
    if (!sdk || !sdkConfigured) {
      set({ offerings: DEFAULT_PAYWALL_OFFERINGS, isLoadingOfferings: false });
      return;
    }
    set({ isLoadingOfferings: true, lastError: null });
    try {
      const offerings = await sdk.getOfferings();
      set({
        offerings: mapOfferingsToOptions(offerings),
        isLoadingOfferings: false,
      });
    } catch (err) {
      set({
        offerings: DEFAULT_PAYWALL_OFFERINGS,
        isLoadingOfferings: false,
        lastError:
          err instanceof Error
            ? err.message
            : 'Unable to load store pricing right now.',
      });
    }
  },

  purchasePlan: async (planId) => {
    const sdk = getPurchasesSdk();
    const targetOption = get().offerings.find((o) => o.id === planId);

    if (!sdk || !sdkConfigured) {
      const message =
        'In-app purchases require a Play Store / App Store build configured with RevenueCat.';
      set({ lastError: message });
      return { ok: false, message };
    }

    if (!targetOption?.rcPackage) {
      const message =
        'This plan is not available from the store yet. Please try again later or restore an existing purchase.';
      set({ lastError: message });
      return { ok: false, message };
    }

    set({ isPurchasing: true, lastError: null, statusMessage: null });
    try {
      const result = await sdk.purchasePackage(targetOption.rcPackage);
      const nextTier = mapCustomerInfoToTier(result.customerInfo);
      set({
        activeTier: nextTier,
        isPurchasing: false,
        statusMessage:
          nextTier === 'lifetime_local'
            ? 'Lifetime Local Pass unlocked.'
            : nextTier === 'plus'
              ? 'Tap a Day Plus unlocked.'
              : 'Purchase completed.',
      });
      await persistTierCache(nextTier);
      return { ok: nextTier !== 'free' };
    } catch (err) {
      const typedErr = err as { userCancelled?: boolean; message?: string };
      if (typedErr?.userCancelled) {
        set({ isPurchasing: false });
        return { ok: false, cancelled: true };
      }
      const message =
        typedErr?.message ?? 'Purchase could not be completed. Your journal data is untouched.';
      set({ isPurchasing: false, lastError: message });
      return { ok: false, message };
    }
  },

  restorePurchases: async () => {
    const sdk = getPurchasesSdk();
    if (!sdk || !sdkConfigured) {
      const message = 'Restore is available on store-installed builds with RevenueCat configured.';
      set({ lastError: message });
      return { ok: false, tier: get().activeTier, message };
    }

    set({ isRestoring: true, lastError: null, statusMessage: null });
    try {
      const info = await sdk.restorePurchases();
      const nextTier = mapCustomerInfoToTier(info);
      await persistTierCache(nextTier);
      const message =
        nextTier === 'plus'
          ? 'Restored Tap a Day Plus entitlement.'
          : nextTier === 'lifetime_local'
            ? 'Restored Lifetime Local Pass entitlement.'
            : 'No active purchases found for this store account.';
      set({
        activeTier: nextTier,
        isRestoring: false,
        statusMessage: message,
      });
      return { ok: nextTier !== 'free', tier: nextTier, message };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to restore purchases right now.';
      set({ isRestoring: false, lastError: message });
      return { ok: false, tier: get().activeTier, message };
    }
  },
}));

/**
 * Maps RevenueCat tiers ('free' | 'plus' | 'lifetime_local') onto Tap a Day feature flags.
 * - 'plus': unlocks all Plus features (on-device + recurring cloud scrapbook credits)
 * - 'lifetime_local': unlocks all on-device Plus features forever, excluding cloudRecurring features
 */
export class RevenueCatEntitlementProvider implements EntitlementProvider {
  private readonly getTierFn: () => EntitlementTier;

  constructor(getTierFn: () => EntitlementTier = () => useEntitlementStore.getState().activeTier) {
    this.getTierFn = getTierFn;
  }

  getActiveTier(): EntitlementTier {
    return this.getTierFn();
  }

  hasEntitlement(tier: FeatureEntitlement): boolean {
    if (tier === 'free') return true;
    const active = this.getTierFn();
    return active === 'plus' || active === 'lifetime_local';
  }

  isFeatureEnabled(key: FeatureKey): boolean {
    const config = FEATURES[key];
    if (!isBaseFeatureEnabled(key)) return false;
    if (config.entitlement === 'free') return true;

    const active = this.getTierFn();
    if (active === 'plus') return true;
    if (active === 'lifetime_local') {
      return !isCloudRecurringFeature(key);
    }
    return false;
  }
}

export async function activateEntitlementSystem(): Promise<void> {
  if (isPaywallBypassed()) {
    setEntitlementProvider(new PermissiveEntitlementProvider());
    return;
  }
  setEntitlementProvider(new RevenueCatEntitlementProvider());
  await useEntitlementStore.getState().initializeBilling();
}
