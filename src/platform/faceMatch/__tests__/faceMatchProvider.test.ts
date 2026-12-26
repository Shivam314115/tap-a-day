import {
  clearDevFeatureOverrides,
  FEATURES,
  isFeatureEnabled,
  loadDevFeatureOverrides,
  saveDevFeatureOverride,
  setEntitlementProvider,
} from '@/src/config/features';
import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import { RevenueCatEntitlementProvider } from '@/src/features/billing';
import {
  computeCosineSimilarity,
  faceMatch,
  NoopFaceMatchProvider,
  normalizeEmbedding,
  setFaceMatchProviderForTesting,
} from '../index';

describe('v2 Phase 1 Feature Flags, Dev Overrides & FaceMatchProvider Stub', () => {
  beforeEach(() => {
    clearDevFeatureOverrides();
    setEntitlementProvider(null);
    setFaceMatchProviderForTesting(null);
  });

  afterAll(() => {
    clearDevFeatureOverrides();
    setEntitlementProvider(null);
    setFaceMatchProviderForTesting(null);
  });

  it('enables sharedTripCapsules while keeping onDeviceFaceMatch disabled by default', () => {
    expect(FEATURES.sharedTripCapsules.enabled).toBe(true);
    expect(FEATURES.sharedTripCapsules.entitlement).toBe('free');
    expect(FEATURES.onDeviceFaceMatch.enabled).toBe(false);
    expect(FEATURES.onDeviceFaceMatch.entitlement).toBe('plus');

    expect(isFeatureEnabled('sharedTripCapsules')).toBe(true);
    expect(isFeatureEnabled('onDeviceFaceMatch')).toBe(false);
  });

  it('persists __DEV__ feature overrides in SQLite and respects plus entitlement for face match', async () => {
    const db = new InMemoryDatabase();
    await runLocalMigrations(db);

    await saveDevFeatureOverride('onDeviceFaceMatch', true, db);

    clearDevFeatureOverrides();
    expect(isFeatureEnabled('onDeviceFaceMatch')).toBe(false);

    await loadDevFeatureOverrides(db);
    expect(isFeatureEnabled('sharedTripCapsules')).toBe(true);
    expect(isFeatureEnabled('onDeviceFaceMatch')).toBe(true);

    // On free tier under RevenueCatEntitlementProvider, plus-gated onDeviceFaceMatch stays false
    setEntitlementProvider(new RevenueCatEntitlementProvider(() => 'free'));
    expect(isFeatureEnabled('sharedTripCapsules')).toBe(true);
    expect(isFeatureEnabled('onDeviceFaceMatch')).toBe(false);

    // On plus tier with dev override enabled, both unlock
    setEntitlementProvider(new RevenueCatEntitlementProvider(() => 'plus'));
    expect(isFeatureEnabled('onDeviceFaceMatch')).toBe(true);
  });

  it('defaults FaceMatchProvider to a safe zero-bloat no-op fallback when native module is absent', async () => {
    const noop = new NoopFaceMatchProvider();
    expect(noop.isAvailable()).toBe(false);
    expect(faceMatch.isAvailable()).toBe(false);
    await expect(faceMatch.extractFaceEmbedding('file:///selfie.jpg')).resolves.toBeNull();
    await expect(faceMatch.detectFacesInPhoto('file:///group.jpg')).resolves.toEqual([]);
  });

  it('computes L2 normalization and cosine similarity cleanly across edge cases', () => {
    const unit = normalizeEmbedding([3, 4]);
    expect(unit[0]).toBeCloseTo(0.6, 5);
    expect(unit[1]).toBeCloseTo(0.8, 5);
    expect(normalizeEmbedding([0, 0])).toEqual([]);
    expect(normalizeEmbedding([])).toEqual([]);

    expect(computeCosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1, 5);
    expect(computeCosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 5);
    expect(computeCosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1, 5);
    expect(computeCosineSimilarity([1, 0], [1])).toBe(0);
    expect(faceMatch.cosineSimilarity([0.6, 0.8], [0.6, 0.8])).toBeCloseTo(1, 5);
  });

  it('delegates to custom FaceMatchProvider when registered for tests/dev build', async () => {
    setFaceMatchProviderForTesting({
      isAvailable: () => true,
      extractFaceEmbedding: async () => [0.6, 0.8],
      detectFacesInPhoto: async () => [
        { boundingBox: { x: 10, y: 20, width: 50, height: 50 }, embedding: [0.6, 0.8], confidence: 0.99 },
      ],
      cosineSimilarity: computeCosineSimilarity,
    });

    expect(faceMatch.isAvailable()).toBe(true);
    expect(await faceMatch.extractFaceEmbedding('file:///selfie.jpg')).toEqual([0.6, 0.8]);
    expect(await faceMatch.detectFacesInPhoto('file:///group.jpg')).toHaveLength(1);
  });
});
