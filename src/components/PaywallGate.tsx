import React from 'react';
import {
  canAccessEntitlement,
  FeatureEntitlement,
  FeatureKey,
  isFeatureEnabled,
} from '@/src/config/features';

export interface PaywallGateProps {
  feature?: FeatureKey;
  entitlement?: FeatureEntitlement;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * No-op PaywallGate placeholder so billing can be wired later without
 * refactoring feature screens. Currently always renders children when the
 * underlying feature flag is enabled.
 */
export function PaywallGate({
  feature,
  entitlement = 'free',
  fallback = null,
  children,
}: PaywallGateProps) {
  const allowed = feature
    ? isFeatureEnabled(feature)
    : canAccessEntitlement(entitlement);

  if (!allowed) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
