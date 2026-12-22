import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export const ALLOWED_FUNNEL_EVENTS = [
  'onboarding_completed',
  'first_memory_saved',
  'export_shared',
] as const;

export type FunnelEventName = (typeof ALLOWED_FUNNEL_EVENTS)[number];

const TELEMETRY_OPT_IN_KEY = '@tapaday_telemetry_enabled_v1';

const SENSITIVE_KEY_PATTERN =
  /^(?:text|text_content|note|notes|entry|title|transcript|ocr|ocr_text|place|place_name|prompt|caption|tag|tags|pin|token|secret|password|uri|media_path|path|email|user|body|content)$/i;

export interface SentryEventLike {
  message?: string;
  user?: unknown;
  request?: unknown;
  breadcrumbs?: unknown[];
  extra?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  tags?: Record<string, string>;
  exception?: {
    values?: { type?: string; value?: string }[];
  };
}

export interface SentrySdkLike {
  init(options: {
    dsn: string;
    sendDefaultPii?: boolean;
    attachScreenshot?: boolean;
    attachViewHierarchy?: boolean;
    enableAutoPerformanceTracing?: boolean;
    beforeSend?: (event: SentryEventLike) => SentryEventLike | null;
  }): void;
  captureMessage?(message: string, level?: string): void;
}

let sentrySdkOverride: SentrySdkLike | null | undefined;
let sentryInitialized = false;

export function setSentrySdkForTesting(sdk: SentrySdkLike | null | undefined): void {
  sentrySdkOverride = sdk;
  sentryInitialized = false;
}

export function isSentryNativeAvailable(): boolean {
  if (sentrySdkOverride !== undefined) {
    return sentrySdkOverride !== null;
  }
  if (Platform.OS === 'web') return false;
  return Boolean((NativeModules as Record<string, unknown> | undefined)?.RNSentry);
}

export function getSentrySdk(): SentrySdkLike | null {
  if (sentrySdkOverride !== undefined) {
    return sentrySdkOverride;
  }
  if (!isSentryNativeAvailable()) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@sentry/react-native') as SentrySdkLike | undefined;
    if (mod && typeof mod.init === 'function') {
      return mod;
    }
    return null;
  } catch {
    return null;
  }
}

export function scrubStringPii(input: string): string {
  return input
    .replace(/file:\/\/[^\s"'`]+/gi, '[redacted-path]')
    .replace(/(?:\/(?:data|storage|home|Users|var|tmp)[^\s"'`]+)/g, '[redacted-path]')
    .replace(/[A-Za-z]:\\[^\s"'`]+/g, '[redacted-path]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]');
}

function sanitizeUnknown(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[truncated]';
  if (typeof value === 'string') return scrubStringPii(value);
  if (Array.isArray(value)) return value.slice(0, 10).map((item) => sanitizeUnknown(item, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY_PATTERN.test(k) ? '[redacted]' : sanitizeUnknown(v, depth + 1);
    }
    return out;
  }
  return value;
}

/**
 * Strips all journal text, file paths, breadcrumbs, request headers, and PII
 * before any crash report can leave the device.
 */
export function scrubSentryEvent(event: SentryEventLike): SentryEventLike {
  const sanitized: SentryEventLike = { ...event };
  delete sanitized.user;
  delete sanitized.request;
  sanitized.breadcrumbs = [];

  if (typeof sanitized.message === 'string') {
    sanitized.message = scrubStringPii(sanitized.message);
  }
  if (sanitized.extra) {
    sanitized.extra = sanitizeUnknown(sanitized.extra) as Record<string, unknown>;
  }
  if (sanitized.contexts) {
    const nextContexts: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(sanitized.contexts)) {
      nextContexts[k] = SENSITIVE_KEY_PATTERN.test(k)
        ? '[redacted]'
        : sanitizeUnknown(v);
    }
    sanitized.contexts = nextContexts;
  }
  if (sanitized.tags) {
    const nextTags: Record<string, string> = {};
    for (const [k, v] of Object.entries(sanitized.tags)) {
      nextTags[k] = SENSITIVE_KEY_PATTERN.test(k) ? '[redacted]' : scrubStringPii(v);
    }
    sanitized.tags = nextTags;
  }
  if (sanitized.exception?.values) {
    sanitized.exception = {
      ...sanitized.exception,
      values: sanitized.exception.values.map((ex) => ({
        ...ex,
        value: typeof ex.value === 'string' ? scrubStringPii(ex.value) : ex.value,
      })),
    };
  }

  return sanitized;
}

export interface TelemetryState {
  telemetryEnabled: boolean;
  isLoaded: boolean;
  sessionFunnelCounts: Record<FunnelEventName, number>;
  loadPreference: () => Promise<void>;
  setTelemetryEnabled: (enabled: boolean) => Promise<void>;
  resetSessionCounts: () => void;
}

const INITIAL_COUNTS: Record<FunnelEventName, number> = {
  onboarding_completed: 0,
  first_memory_saved: 0,
  export_shared: 0,
};

export const useTelemetryStore = create<TelemetryState>((set) => ({
  telemetryEnabled: true,
  isLoaded: false,
  sessionFunnelCounts: { ...INITIAL_COUNTS },

  loadPreference: async () => {
    try {
      const saved = await AsyncStorage.getItem(TELEMETRY_OPT_IN_KEY);
      set({
        telemetryEnabled: saved === 'false' ? false : true,
        isLoaded: true,
      });
    } catch {
      set({ isLoaded: true });
    }
  },

  setTelemetryEnabled: async (enabled: boolean) => {
    set({ telemetryEnabled: enabled, isLoaded: true });
    try {
      await AsyncStorage.setItem(TELEMETRY_OPT_IN_KEY, enabled ? 'true' : 'false');
    } catch {
      // Ignore storage failures safely
    }
  },

  resetSessionCounts: () => set({ sessionFunnelCounts: { ...INITIAL_COUNTS } }),
}));

export async function initializePrivacyDiagnostics(): Promise<void> {
  await useTelemetryStore.getState().loadPreference();
  if (!useTelemetryStore.getState().telemetryEnabled) {
    return;
  }

  const dsn = (process.env.EXPO_PUBLIC_SENTRY_DSN ?? '').trim();
  const sdk = getSentrySdk();
  if (!dsn || !sdk || sentryInitialized) {
    return;
  }

  sdk.init({
    dsn,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    enableAutoPerformanceTracing: false,
    beforeSend: (event) => {
      if (!useTelemetryStore.getState().telemetryEnabled) {
        return null;
      }
      return scrubSentryEvent(event);
    },
  });
  sentryInitialized = true;
}

/**
 * Minimal, opt-outable anonymous funnel logger for exactly 3 launch milestones.
 * Zero entry text, zero dates, zero file paths, zero location data.
 */
export function logFunnelEvent(eventName: FunnelEventName): boolean {
  if (!ALLOWED_FUNNEL_EVENTS.includes(eventName)) {
    return false;
  }
  const state = useTelemetryStore.getState();
  if (!state.telemetryEnabled) {
    return false;
  }

  useTelemetryStore.setState((prev) => ({
    sessionFunnelCounts: {
      ...prev.sessionFunnelCounts,
      [eventName]: (prev.sessionFunnelCounts[eventName] ?? 0) + 1,
    },
  }));

  if (sentryInitialized) {
    const sdk = getSentrySdk();
    sdk?.captureMessage?.(`funnel:${eventName}`, 'info');
  }

  return true;
}

const FIRST_MEMORY_LOGGED_KEY = '@tapaday_first_memory_logged_v1';

export async function recordFirstMemorySavedOnce(): Promise<boolean> {
  try {
    const alreadyLogged = await AsyncStorage.getItem(FIRST_MEMORY_LOGGED_KEY);
    if (alreadyLogged === 'true') {
      return false;
    }
    await AsyncStorage.setItem(FIRST_MEMORY_LOGGED_KEY, 'true');
  } catch {
    // Still attempt anonymous counter even if storage unavailable
  }
  return logFunnelEvent('first_memory_saved');
}
