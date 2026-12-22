import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FeatureKey, FEATURES, isCloudRecurringFeature } from '@/src/config/features';
import { useTheme } from '@/src/theme';
import { useReducedMotion } from '@/src/animation';
import {
  OfferingPlanId,
  PaywallOfferingOption,
  useEntitlementStore,
} from '@/src/features/billing';

export interface PaywallModalProps {
  visible: boolean;
  feature?: FeatureKey;
  onClose: () => void;
}

interface FeaturePitch {
  title: string;
  headline: string;
  bullets: string[];
}

const FEATURE_PITCHES: Partial<Record<FeatureKey, FeaturePitch>> = {
  patterns: {
    title: 'Patterns & Mood Insights',
    headline: 'Spot gentle correlations across your moods, habits, and writing cadence.',
    bullets: [
      'On-device correlations requiring 14+ samples',
      'Sample sizes shown transparently with non-causal framing',
      'Zero data leaves your device',
    ],
  },
  stickerCutouts: {
    title: 'Sticker Cutouts',
    headline: 'Turn photos into reusable stickers for your daily notebook pages.',
    bullets: [
      'Subject cutouts or manual crop saved privately on-device',
      'Place and resize stickers across any journal spread',
      'Works offline anytime',
    ],
  },
  aestheticPacks: {
    title: 'Aesthetic Stationery Packs',
    headline: 'Switch paper grains, palettes, and sticker sets to match your mood.',
    bullets: [
      'Includes Dark Academia, Y2K, Coquette, and Minimal Mono',
      'Import & export custom JSON theme packs locally',
      'Applies cleanly in both Light & Dark themes',
    ],
  },
  hiddenVaultDecoy: {
    title: 'Hidden Decoy Vault',
    headline: 'Configure a secondary decoy PIN that opens an isolated empty journal.',
    bullets: [
      'Salted secure PIN hashing on-device',
      'Separate decoy database namespace never loads private entries',
      'Full local control over your privacy',
    ],
  },
  yearInColors: {
    title: 'Year in Colors Poster',
    headline: 'Extract dominant hues from your photos into a shareable annual palette.',
    bullets: [
      'On-device color extraction cached locally in SQLite',
      'Export high-resolution monthly swatch posters',
      'Zero cloud uploads required',
    ],
  },
  memoryBookPdf: {
    title: 'A5 Memory Book PDF',
    headline: 'Compile an entire year into an offline, Tidy-Page A5 keepsake PDF.',
    bullets: [
      'Generated completely offline with downsampled images',
      'Includes your year-in-review recap and photo spreads',
      'Share or save directly via OS share sheet',
    ],
  },
  bespokeCollectionScrapbook: {
    title: 'Bespoke AI Magazine PDF',
    headline: 'Turn any curated collection into an editorial magazine layout crafted by AI.',
    bullets: [
      'Requires Tap a Day Plus (recurring cloud frontier-AI service)',
      'Zero server retention — processed strictly in memory',
      'Download print-ready A5 spreads straight to your phone',
    ],
  },
  pageCards: {
    title: 'Clean Watermark-Free Exports',
    headline: 'Remove the Tap a Day footer mark on shared 9:16 Page Cards and Receipts.',
    bullets: [
      'Export crisp minimalist spreads for friends or stories',
      'Keep privacy blur toggles whenever you need them',
      'Available on both Plus & Lifetime Local Pass',
    ],
  },
  timeCapsules: {
    title: 'Unlimited Time Capsules',
    headline: 'Seal as many future letters and pages as you want (Free includes 1 active).',
    bullets: [
      'Hidden cleanly from Search, Echoes & Insights until unlock date',
      'Local unlock notification on the scheduled morning',
      'Available on both Plus & Lifetime Local Pass',
    ],
  },
};

const DEFAULT_PITCH: FeaturePitch = {
  title: 'Tap a Day Plus',
  headline: 'Unlock deeper reflections, stationery packs, and clean keepsake exports.',
  bullets: [
    'All local Plus tools: Patterns, Stickers, Aesthetic Packs & PDF Memory Book',
    'Unlimited Time Capsules & watermark-free Page Cards',
    'Optional Plus subscription also includes cloud Bespoke AI Magazines',
  ],
};

export function PaywallModal({ visible, feature, onClose }: PaywallModalProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const {
    activeTier,
    offerings,
    isLoadingOfferings,
    isPurchasing,
    isRestoring,
    statusMessage,
    lastError,
    fetchOfferings,
    purchasePlan,
    restorePurchases,
    clearMessages,
  } = useEntitlementStore();

  const [selectedPlanId, setSelectedPlanId] = useState<OfferingPlanId>('plus_annual');
  const [legalTab, setLegalTab] = useState<'none' | 'privacy' | 'terms'>('none');

  const requiresCloudSubscription = Boolean(feature && isCloudRecurringFeature(feature));
  const pitch = (feature && FEATURE_PITCHES[feature]) || DEFAULT_PITCH;

  const handleClose = () => {
    setSelectedPlanId('plus_annual');
    setLegalTab('none');
    clearMessages();
    onClose();
  };

  useEffect(() => {
    if (visible) {
      clearMessages();
      void fetchOfferings();
    }
  }, [clearMessages, fetchOfferings, visible]);

  const selectedOption =
    offerings.find((o) => o.id === selectedPlanId) ?? offerings[0];

  const handleConfirmPurchase = async () => {
    if (!selectedOption) return;
    const res = await purchasePlan(selectedOption.id);
    if (res.ok) {
      handleClose();
    }
  };

  const handleRestore = async () => {
    const res = await restorePurchases();
    if (res.ok) {
      handleClose();
    }
  };

  const renderPlanCard = (option: PaywallOfferingOption) => {
    const isSelected = selectedOption?.id === option.id;
    const disabledForCloud = requiresCloudSubscription && option.tier === 'lifetime_local';

    return (
      <Pressable
        key={option.id}
        accessibilityRole="radio"
        accessibilityLabel={`${option.title}, ${option.priceString}`}
        accessibilityState={{ selected: isSelected, disabled: disabledForCloud }}
        disabled={disabledForCloud || isPurchasing || isRestoring}
        onPress={() => setSelectedPlanId(option.id)}
        style={({ pressed }) => [
          styles.planCard,
          {
            backgroundColor: isSelected ? theme.colors.surfaceVariant : theme.colors.surface,
            borderColor: isSelected ? theme.colors.primary : theme.colors.outline,
            borderWidth: isSelected ? 2 : 1,
            borderRadius: theme.radii.sm,
            opacity: disabledForCloud ? 0.5 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <View style={styles.planTopRow}>
          <View style={styles.planTitleWrap}>
            <Text
              style={[
                styles.planTitle,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
              ]}
            >
              {option.title}
            </Text>
            {option.badge ? (
              <View
                style={[
                  styles.badgePill,
                  {
                    backgroundColor:
                      option.id === 'plus_annual'
                        ? theme.colors.primary
                        : theme.colors.notebook.paperRaised,
                    borderRadius: theme.radii.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    {
                      color:
                        option.id === 'plus_annual'
                          ? theme.colors.onPrimary
                          : theme.colors.onSurface,
                      fontFamily: theme.fonts.uiBold,
                    },
                  ]}
                >
                  {option.badge}
                </Text>
              </View>
            ) : null}
          </View>
          <Text
            style={[
              styles.planPrice,
              { color: theme.colors.primary, fontFamily: theme.fonts.uiBold },
            ]}
          >
            {option.priceString}
          </Text>
        </View>
        <Text
          style={[
            styles.planSub,
            { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
          ]}
        >
          {disabledForCloud
            ? 'Excludes recurring cloud AI magazine generation.'
            : `${option.subtitle} · ${option.periodLabel}`}
        </Text>
      </Pressable>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? 'none' : 'fade'}
      onRequestClose={handleClose}
    >
      <View style={[styles.backdrop, { backgroundColor: theme.colors.backdrop }]}>
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            theme.shadows.paper,
            {
              backgroundColor: theme.colors.background,
              borderColor: theme.colors.inkOutline,
              borderRadius: theme.radii.md,
            },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.headerTitleWrap}>
              <Ionicons name="sparkles" size={18} color={theme.colors.primary} />
              <Text
                style={[
                  styles.headerTitle,
                  { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
                ]}
              >
                {pitch.title}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close upgrade modal"
              onPress={handleClose}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={theme.colors.onSurface} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            <Text
              style={[
                styles.headline,
                { color: theme.colors.onSurface, fontFamily: theme.fonts.editorialBold },
              ]}
            >
              {pitch.headline}
            </Text>

            {feature && FEATURES[feature] ? (
              <Text
                style={[
                  styles.featureDesc,
                  { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                {FEATURES[feature].description}
              </Text>
            ) : null}

            <View style={styles.bulletsBox}>
              {pitch.bullets.map((bullet) => (
                <View key={bullet} style={styles.bulletRow}>
                  <Ionicons name="checkmark-circle" size={16} color={theme.colors.primary} />
                  <Text
                    style={[
                      styles.bulletText,
                      { color: theme.colors.onSurface, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    {bullet}
                  </Text>
                </View>
              ))}
            </View>

            {activeTier === 'lifetime_local' && requiresCloudSubscription ? (
              <View
                style={[
                  styles.noticeBox,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.noticeText,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  You hold a Lifetime Local Pass (all on-device Plus features unlocked). Cloud Bespoke AI Magazine generation uses Plus recurring cloud credits.
                </Text>
              </View>
            ) : null}

            {isLoadingOfferings ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={theme.colors.primary} />
                <Text
                  style={[
                    styles.loadingText,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Loading plans from store...
                </Text>
              </View>
            ) : null}

            <View style={styles.plansStack} accessibilityRole="radiogroup">
              {offerings.map(renderPlanCard)}
            </View>

            {lastError ? (
              <View
                style={[
                  styles.feedbackBox,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.danger,
                    borderRadius: theme.radii.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.feedbackText,
                    { color: theme.colors.danger, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  {lastError}
                </Text>
              </View>
            ) : null}

            {statusMessage ? (
              <View
                style={[
                  styles.feedbackBox,
                  {
                    backgroundColor: theme.colors.surfaceVariant,
                    borderColor: theme.colors.primary,
                    borderRadius: theme.radii.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.feedbackText,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  {statusMessage}
                </Text>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Continue with ${selectedOption?.title ?? 'Plus'}`}
              disabled={isPurchasing || isRestoring}
              onPress={() => void handleConfirmPurchase()}
              style={({ pressed }) => [
                styles.ctaButton,
                {
                  backgroundColor: theme.colors.primary,
                  borderColor: theme.colors.inkOutline,
                  borderRadius: theme.radii.sm,
                  opacity: isPurchasing || pressed ? 0.8 : 1,
                },
              ]}
            >
              {isPurchasing ? (
                <ActivityIndicator size="small" color={theme.colors.onPrimary} />
              ) : (
                <Text
                  style={[
                    styles.ctaText,
                    { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  {selectedOption ? `Unlock · ${selectedOption.priceString}` : 'Unlock Now'}
                </Text>
              )}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Restore Purchases"
              disabled={isPurchasing || isRestoring}
              onPress={() => void handleRestore()}
              style={({ pressed }) => [
                styles.restoreBtn,
                {
                  borderColor: theme.colors.outline,
                  borderRadius: theme.radii.sm,
                  opacity: isRestoring || pressed ? 0.7 : 1,
                },
              ]}
            >
              {isRestoring ? (
                <ActivityIndicator size="small" color={theme.colors.primary} />
              ) : (
                <Text
                  style={[
                    styles.restoreText,
                    { color: theme.colors.onSurface, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Restore Purchases
                </Text>
              )}
            </Pressable>

            <View style={styles.legalLinksRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="View Privacy Policy"
                onPress={() => setLegalTab((prev) => (prev === 'privacy' ? 'none' : 'privacy'))}
                style={styles.legalLinkBtn}
              >
                <Text
                  style={[
                    styles.legalLinkText,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  Privacy Policy
                </Text>
              </Pressable>
              <Text style={{ color: theme.colors.onSurfaceMuted }}>·</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="View Terms of Use"
                onPress={() => setLegalTab((prev) => (prev === 'terms' ? 'none' : 'terms'))}
                style={styles.legalLinkBtn}
              >
                <Text
                  style={[
                    styles.legalLinkText,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  Terms of Use
                </Text>
              </Pressable>
            </View>

            {legalTab !== 'none' ? (
              <View
                style={[
                  styles.legalCard,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.outline,
                    borderRadius: theme.radii.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.legalBody,
                    { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  {legalTab === 'privacy'
                    ? 'Tap a Day stores journal entries, photos, recordings, and search indexes exclusively on your device. Store purchase verification via RevenueCat checks only entitlement receipts from Apple App Store / Google Play and never reads or transmits journal contents.'
                    : 'Tap a Day Plus subscriptions renew automatically unless cancelled at least 24 hours before the current period ends through your App Store or Google Play settings. Lifetime Local Pass is a one-time purchase unlocking all on-device Plus features permanently (excluding recurring cloud AI magazine generation).'}
                </Text>
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  sheet: {
    maxHeight: '90%',
    borderWidth: 1.5,
    padding: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  headerTitle: {
    fontSize: 17,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    gap: 12,
    paddingBottom: 6,
  },
  headline: {
    fontSize: 18,
    lineHeight: 25,
  },
  featureDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  bulletsBox: {
    gap: 6,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  noticeBox: {
    borderWidth: 1,
    padding: 10,
  },
  noticeText: {
    fontSize: 12,
    lineHeight: 18,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  loadingText: {
    fontSize: 12,
  },
  plansStack: {
    gap: 8,
  },
  planCard: {
    padding: 12,
    gap: 4,
    minHeight: 56,
  },
  planTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  planTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  planTitle: {
    fontSize: 14,
  },
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 10,
  },
  planPrice: {
    fontSize: 14,
  },
  planSub: {
    fontSize: 12,
    lineHeight: 17,
  },
  feedbackBox: {
    borderWidth: 1,
    padding: 10,
  },
  feedbackText: {
    fontSize: 12,
    lineHeight: 17,
  },
  ctaButton: {
    minHeight: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  ctaText: {
    fontSize: 15,
  },
  restoreBtn: {
    minHeight: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  restoreText: {
    fontSize: 14,
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  legalLinkBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  legalLinkText: {
    fontSize: 12,
    textDecorationLine: 'underline',
  },
  legalCard: {
    borderWidth: 1,
    padding: 10,
  },
  legalBody: {
    fontSize: 12,
    lineHeight: 18,
  },
});
