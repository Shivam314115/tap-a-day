import {
  ALLOWED_FUNNEL_EVENTS,
  initializePrivacyDiagnostics,
  logFunnelEvent,
  scrubSentryEvent,
  setSentrySdkForTesting,
  useTelemetryStore,
} from '../privacyTelemetry';

describe('Privacy-Safe Diagnostics & Funnel Telemetry (Phase 4)', () => {
  const originalDsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://public@example.ingest.sentry.io/123';
    useTelemetryStore.setState({
      telemetryEnabled: true,
      isLoaded: true,
      sessionFunnelCounts: {
        onboarding_completed: 0,
        first_memory_saved: 0,
        export_shared: 0,
      },
    });
    setSentrySdkForTesting(undefined);
  });

  afterEach(() => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = originalDsn;
    setSentrySdkForTesting(undefined);
  });

  it('strips user objects, breadcrumbs, file paths, emails, and journal keys in beforeSend scrub', () => {
    const rawEvent = {
      message:
        'Failed reading file:///data/user/0/com.tapaday.app/files/photo.jpg for user alice@example.com',
      user: { id: 'usr-1', email: 'alice@example.com' },
      request: { url: 'https://example.com?token=abc', headers: { Authorization: 'Bearer xyz' } },
      breadcrumbs: [{ message: 'Opened secret journal text' }],
      extra: {
        text_content: 'My very private secret diary text',
        ocr_text: 'Coffee receipt #9',
        safeMetric: 'ok',
        nestedPath: '/storage/emulated/0/DCIM/img.png',
      },
      exception: {
        values: [
          {
            type: 'Error',
            value: 'Cannot open /home/shivam/secret.db for bob@test.org',
          },
        ],
      },
    };

    const scrubbed = scrubSentryEvent(rawEvent);
    expect(scrubbed.user).toBeUndefined();
    expect(scrubbed.request).toBeUndefined();
    expect(scrubbed.breadcrumbs).toEqual([]);
    expect(scrubbed.message).not.toContain('file:///');
    expect(scrubbed.message).not.toContain('alice@example.com');
    expect(scrubbed.message).toContain('[redacted-path]');
    expect(scrubbed.message).toContain('[redacted-email]');
    expect(scrubbed.extra?.text_content).toBe('[redacted]');
    expect(scrubbed.extra?.ocr_text).toBe('[redacted]');
    expect(scrubbed.extra?.nestedPath).toBe('[redacted-path]');
    expect(scrubbed.extra?.safeMetric).toBe('ok');
    expect(scrubbed.exception?.values?.[0]?.value).not.toContain('/home/shivam');
    expect(scrubbed.exception?.values?.[0]?.value).not.toContain('bob@test.org');
  });

  it('enforces the exact 3 anonymous funnel events and respects telemetry opt-out', async () => {
    const captureMessage = jest.fn();
    const init = jest.fn();
    setSentrySdkForTesting({ init, captureMessage });

    await initializePrivacyDiagnostics();
    expect(init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: 'https://public@example.ingest.sentry.io/123',
        sendDefaultPii: false,
        attachScreenshot: false,
      }),
    );

    expect(ALLOWED_FUNNEL_EVENTS).toEqual([
      'onboarding_completed',
      'first_memory_saved',
      'export_shared',
    ]);

    expect(logFunnelEvent('onboarding_completed')).toBe(true);
    expect(logFunnelEvent('first_memory_saved')).toBe(true);
    expect(logFunnelEvent('export_shared')).toBe(true);
    expect(captureMessage).toHaveBeenCalledWith('funnel:onboarding_completed', 'info');
    expect(captureMessage).toHaveBeenCalledWith('funnel:first_memory_saved', 'info');
    expect(captureMessage).toHaveBeenCalledWith('funnel:export_shared', 'info');

    // Runtime guard ignores unapproved event names
    expect(logFunnelEvent('secret_entry_opened' as any)).toBe(false);

    // Opt-out stops both local counting and Sentry messages
    await useTelemetryStore.getState().setTelemetryEnabled(false);
    captureMessage.mockClear();
    expect(logFunnelEvent('export_shared')).toBe(false);
    expect(captureMessage).not.toHaveBeenCalled();
  });
});
