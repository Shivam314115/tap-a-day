import React from 'react';
import { Text } from 'react-native';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { PaywallGate } from '../PaywallGate';
import { setEntitlementProvider } from '@/src/config/features';
import {
  RevenueCatEntitlementProvider,
  setPurchasesSdkForTesting,
  useEntitlementStore,
} from '@/src/features/billing';

describe('PaywallGate & PaywallModal (Phase 3)', () => {
  beforeEach(() => {
    useEntitlementStore.setState({
      activeTier: 'free',
      isInitialized: true,
      sdkAvailable: false,
      statusMessage: null,
      lastError: null,
    });
    setPurchasesSdkForTesting(null);
    setEntitlementProvider(new RevenueCatEntitlementProvider());
  });

  afterEach(async () => {
    await cleanup();
    setPurchasesSdkForTesting(undefined);
    setEntitlementProvider(null);
  });

  it('renders Plus lock card and themed PaywallModal with Annual/Monthly/Lifetime offerings & Restore', async () => {
    const { getByLabelText, getByText, queryByText } = await render(
      <PaywallGate feature="patterns">
        <Text>Unlocked Patterns Grid</Text>
      </PaywallGate>,
    );

    expect(queryByText('Unlocked Patterns Grid')).toBeNull();
    expect(getByText('Tap a Day Plus Feature')).toBeTruthy();

    await fireEvent.press(getByLabelText('Unlock patterns'));
    await waitFor(() => {
      expect(getByText('Patterns & Mood Insights')).toBeTruthy();
      expect(getByText('Best Value')).toBeTruthy();
      expect(getByText('Tap a Day Plus · Annual')).toBeTruthy();
      expect(getByText('Tap a Day Plus · Monthly')).toBeTruthy();
      expect(getByText('Lifetime Local Pass')).toBeTruthy();
      expect(getByLabelText('Restore Purchases')).toBeTruthy();
      expect(getByLabelText('View Privacy Policy')).toBeTruthy();
      expect(getByLabelText('View Terms of Use')).toBeTruthy();
    });

    await fireEvent.press(getByLabelText('View Privacy Policy'));
    expect(getByText(/never reads or transmits journal contents/i)).toBeTruthy();

    await fireEvent.press(getByLabelText('View Terms of Use'));
    expect(getByText(/Lifetime Local Pass is a one-time purchase/i)).toBeTruthy();
  });

  it('unlocks on-device Plus features on lifetime_local while gating cloud Bespoke Magazine', async () => {
    useEntitlementStore.getState().setTierForTesting('lifetime_local');

    const localGate = await render(
      <PaywallGate feature="yearInColors">
        <Text>Unlocked Year In Colors</Text>
      </PaywallGate>,
    );
    expect(localGate.getByText('Unlocked Year In Colors')).toBeTruthy();

    const cloudGate = await render(
      <PaywallGate feature="bespokeCollectionScrapbook">
        <Text>Unlocked Bespoke Cloud Magazine</Text>
      </PaywallGate>,
    );
    expect(cloudGate.queryByText('Unlocked Bespoke Cloud Magazine')).toBeNull();
    expect(cloudGate.getByLabelText('Unlock bespokeCollectionScrapbook')).toBeTruthy();
  });

  it('keeps disabled v1 features behind fallback without showing paywall upgrade CTA', async () => {
    const { getByText, queryByLabelText } = await render(
      <PaywallGate
        feature="templatesAndFocus"
        fallback={<Text>Streamlined for v1</Text>}
      >
        <Text>Focus Timer Content</Text>
      </PaywallGate>,
    );

    expect(getByText('Streamlined for v1')).toBeTruthy();
    expect(queryByLabelText('Unlock templatesAndFocus')).toBeNull();
  });
});
