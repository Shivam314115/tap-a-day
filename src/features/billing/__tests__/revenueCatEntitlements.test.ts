import {
  getEntitlementProvider,
  setEntitlementProvider,
} from '@/src/config/features';
import {
  mapCustomerInfoToTier,
  mapOfferingsToOptions,
  RevenueCatEntitlementProvider,
  setPurchasesSdkForTesting,
  useEntitlementStore,
} from '../revenueCatEntitlements';

describe('RevenueCat Entitlements & Tier Mapping', () => {
  const originalAndroidKey = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
  const originalIosKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY = 'goog_test_rc_key';
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY = 'appl_test_rc_key';
    useEntitlementStore.setState({
      activeTier: 'free',
      isInitialized: false,
      sdkAvailable: false,
      statusMessage: null,
      lastError: null,
    });
    setPurchasesSdkForTesting(undefined);
  });

  afterEach(() => {
    process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY = originalAndroidKey;
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY = originalIosKey;
    setPurchasesSdkForTesting(undefined);
    setEntitlementProvider(null);
  });

  it('maps CustomerInfo entitlement keys cleanly to free, plus, and lifetime_local', () => {
    expect(mapCustomerInfoToTier(null)).toBe('free');
    expect(mapCustomerInfoToTier({ entitlements: { active: {} } })).toBe('free');
    expect(mapCustomerInfoToTier({ entitlements: { active: { plus: {} } } })).toBe('plus');
    expect(mapCustomerInfoToTier({ entitlements: { active: { tapaday_plus: {} } } })).toBe('plus');
    expect(
      mapCustomerInfoToTier({ entitlements: { active: { lifetime_local: {} } } }),
    ).toBe('lifetime_local');
    // Plus takes precedence over lifetime_local if user holds both
    expect(
      mapCustomerInfoToTier({
        entitlements: { active: { lifetime_local: {}, plus: {} } },
      }),
    ).toBe('plus');
  });

  it('enforces feature gating per tier and respects disabled v1 flags', () => {
    let tier: 'free' | 'plus' | 'lifetime_local' = 'free';
    const provider = new RevenueCatEntitlementProvider(() => tier);

    // Free user: free features ok, Plus features locked
    expect(provider.isFeatureEnabled('smartFeatures')).toBe(true);
    expect(provider.isFeatureEnabled('echoes')).toBe(true);
    expect(provider.isFeatureEnabled('patterns')).toBe(false);
    expect(provider.isFeatureEnabled('bespokeCollectionScrapbook')).toBe(false);
    expect(provider.hasEntitlement('plus')).toBe(false);

    // Lifetime Local Pass: unlocks all on-device Plus features, excludes recurring cloud credits
    tier = 'lifetime_local';
    expect(provider.getActiveTier()).toBe('lifetime_local');
    expect(provider.hasEntitlement('plus')).toBe(true);
    expect(provider.isFeatureEnabled('patterns')).toBe(true);
    expect(provider.isFeatureEnabled('stickerCutouts')).toBe(true);
    expect(provider.isFeatureEnabled('aestheticPacks')).toBe(true);
    expect(provider.isFeatureEnabled('hiddenVaultDecoy')).toBe(true);
    expect(provider.isFeatureEnabled('yearInColors')).toBe(true);
    expect(provider.isFeatureEnabled('memoryBookPdf')).toBe(true);
    expect(provider.isFeatureEnabled('bespokeCollectionScrapbook')).toBe(false);

    // Plus subscription: unlocks all enabled Plus features including cloud scrapbook, never disabled flags
    tier = 'plus';
    expect(provider.isFeatureEnabled('bespokeCollectionScrapbook')).toBe(true);
    expect(provider.isFeatureEnabled('templatesAndFocus')).toBe(false);
    expect(provider.isFeatureEnabled('timeMapPings')).toBe(false);
    expect(provider.isFeatureEnabled('localSlm')).toBe(false);
  });

  it('maps store offerings dynamically and handles purchase, cancel, and restore', async () => {
    const annualPkg = {
      identifier: '$rc_annual',
      packageType: 'ANNUAL',
      product: { priceString: '$27.99' },
    };
    const monthlyPkg = {
      identifier: '$rc_monthly',
      packageType: 'MONTHLY',
      product: { priceString: '$3.49' },
    };
    const lifetimePkg = {
      identifier: '$rc_lifetime',
      packageType: 'LIFETIME',
      product: { priceString: '$54.99' },
    };

    const mockSdk = {
      configure: jest.fn(),
      getOfferings: jest.fn(async () => ({
        current: {
          annual: annualPkg,
          monthly: monthlyPkg,
          lifetime: lifetimePkg,
          availablePackages: [annualPkg, monthlyPkg, lifetimePkg],
        },
      })),
      purchasePackage: jest.fn(async (pkg) => ({
        customerInfo: {
          entitlements: {
            active:
              pkg.identifier === '$rc_lifetime'
                ? { lifetime_local: {} }
                : { plus: {} },
          },
        },
      })),
      restorePurchases: jest.fn(async () => ({
        entitlements: { active: { plus: {} } },
      })),
      getCustomerInfo: jest.fn(async () => ({
        entitlements: { active: {} },
      })),
      addCustomerInfoUpdateListener: jest.fn(),
    };

    setPurchasesSdkForTesting(mockSdk);
    await useEntitlementStore.getState().initializeBilling();

    expect(mockSdk.configure).toHaveBeenCalledWith({
      apiKey: expect.stringMatching(/^(goog_test_rc_key|appl_test_rc_key)$/),
    });
    const opts = useEntitlementStore.getState().offerings;
    expect(opts.find((o) => o.id === 'plus_annual')?.priceString).toBe('$27.99 / yr');
    expect(opts.find((o) => o.id === 'plus_annual')?.badge).toBe('Best Value');
    expect(opts.find((o) => o.id === 'lifetime_local')?.priceString).toBe('$54.99 once');

    const buyRes = await useEntitlementStore.getState().purchasePlan('lifetime_local');
    expect(buyRes.ok).toBe(true);
    expect(useEntitlementStore.getState().activeTier).toBe('lifetime_local');

    // Simulate user cancel
    mockSdk.purchasePackage.mockRejectedValueOnce({ userCancelled: true });
    const cancelRes = await useEntitlementStore.getState().purchasePlan('plus_monthly');
    expect(cancelRes).toEqual({ ok: false, cancelled: true });

    // Restore upgrades back to Plus
    const restoreRes = await useEntitlementStore.getState().restorePurchases();
    expect(restoreRes.ok).toBe(true);
    expect(restoreRes.tier).toBe('plus');
    expect(useEntitlementStore.getState().activeTier).toBe('plus');

    // Verify mapOfferingsToOptions gracefully falls back when null
    expect(mapOfferingsToOptions(null)).toHaveLength(3);
    expect(getEntitlementProvider()).toBeTruthy();
  });
});
