import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  canAccessEntitlement,
  FeatureEntitlement,
  FeatureKey,
  FEATURES,
  isBaseFeatureEnabled,
  isFeatureEnabled,
} from '@/src/config/features';
import { useEntitlementStore } from '@/src/features/billing';
import { useTheme } from '@/src/theme';
import { PaywallModal } from './PaywallModal';

export interface PaywallGateProps {
  feature?: FeatureKey;
  entitlement?: FeatureEntitlement;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Entitlement gate backed by the active EntitlementProvider (Permissive in __DEV__
 * or EXPO_PUBLIC_BYPASS_PAYWALL=true; RevenueCatEntitlementProvider in production).
 * - If the feature flag itself is disabled (enabled: false), renders `fallback`.
 * - If enabled but locked behind Plus / Lifetime Local, renders `fallback` if provided
 *   or an interactive Paper & Ink unlock card launching `PaywallModal`.
 */
export function PaywallGate({
  feature,
  entitlement = 'free',
  fallback,
  children,
}: PaywallGateProps) {
  const theme = useTheme();
  const [modalOpen, setModalOpen] = useState(false);
  // Subscribe to tier changes so gates unlock immediately after purchase/restore
  useEntitlementStore((s) => s.activeTier);

  const featureDisabledByFlag = Boolean(feature && !isBaseFeatureEnabled(feature));
  if (featureDisabledByFlag) {
    return <>{fallback ?? null}</>;
  }

  const allowed = feature
    ? isFeatureEnabled(feature)
    : canAccessEntitlement(entitlement);

  if (allowed) {
    return <>{children}</>;
  }

  if (fallback !== undefined) {
    return <>{fallback}</>;
  }

  const description = feature
    ? FEATURES[feature].description
    : 'Unlock with Tap a Day Plus';

  return (
    <>
      <View
        style={[
          styles.lockedCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outline,
            borderRadius: theme.radii.sm,
          },
        ]}
      >
        <View style={styles.lockedHeader}>
          <Ionicons name="sparkles-outline" size={16} color={theme.colors.primary} />
          <Text
            style={[
              styles.lockedTitle,
              { color: theme.colors.onSurface, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Tap a Day Plus Feature
          </Text>
        </View>
        <Text
          style={[
            styles.lockedDesc,
            { color: theme.colors.onSurfaceMuted, fontFamily: theme.fonts.ui },
          ]}
        >
          {description}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={feature ? `Unlock ${feature}` : 'Unlock Tap a Day Plus'}
          onPress={() => setModalOpen(true)}
          style={({ pressed }) => [
            styles.unlockBtn,
            {
              backgroundColor: theme.colors.primary,
              borderColor: theme.colors.inkOutline,
              borderRadius: theme.radii.sm,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Text
            style={[
              styles.unlockBtnText,
              { color: theme.colors.onPrimary, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Unlock with Plus
          </Text>
        </Pressable>
      </View>

      <PaywallModal
        visible={modalOpen}
        feature={feature}
        onClose={() => setModalOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  lockedCard: {
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  lockedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lockedTitle: {
    fontSize: 14,
  },
  lockedDesc: {
    fontSize: 12,
    lineHeight: 18,
  },
  unlockBtn: {
    minHeight: 44,
    borderWidth: 1,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  unlockBtnText: {
    fontSize: 13,
  },
});
