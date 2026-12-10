import { Platform } from 'react-native';
import { format, startOfDay, endOfDay } from 'date-fns';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Location from 'expo-location';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import { crypto } from '@/src/platform/crypto';
import {
  LocalMemoryRepository,
  LocalMemory,
  LocalMemoryItem,
} from '@/src/features/memories/localMemoryRepository';
import { notifications } from '@/src/platform/notifications';

// --- 3.1 Evening Day Draft ---

export interface DayDraftPhoto {
  id: string;
  uri: string;
  filename?: string;
  creationTime: number;
  latitude?: number | null;
  longitude?: number | null;
  placeLabel?: string | null;
}

export interface DayDraftAssembly {
  date: string;
  title: string;
  bodyText: string;
  photos: DayDraftPhoto[];
  placeName: string | null;
  latitude: number | null;
  longitude: number | null;
  cachedWeather: string | null;
  stepsCount: number | null;
}

export interface DayDraftSettings {
  enabled: boolean;
  hour: number;
  minute: number;
  includeSteps: boolean;
  cachedWeatherLabel: string | null;
}

const SETTING_DAY_DRAFT = 'day_draft_settings_v1';
const SETTING_TIMEMAP_OPTIN = 'time_map_pings_enabled_v1';

export function assembleDayDraftFromSignals(input: {
  date: string;
  photos: DayDraftPhoto[];
  cachedWeather?: string | null;
  stepsCount?: number | null;
}): DayDraftAssembly {
  const firstWithCoords = input.photos.find(
    (p) => typeof p.latitude === 'number' && typeof p.longitude === 'number',
  );
  const placeName =
    firstWithCoords?.placeLabel ||
    (firstWithCoords
      ? `Near ${firstWithCoords.latitude!.toFixed(3)}, ${firstWithCoords.longitude!.toFixed(3)}`
      : null);

  const lines: string[] = [];
  if (input.photos.length > 0) {
    lines.push(
      `Captured ${input.photos.length} ${input.photos.length === 1 ? 'photo' : 'photos'} today.`,
    );
  }
  if (placeName) {
    lines.push(`Place stamp from photo EXIF: ${placeName}.`);
  }
  if (input.cachedWeather) {
    lines.push(`Local weather note: ${input.cachedWeather}.`);
  }
  if (typeof input.stepsCount === 'number' && input.stepsCount > 0) {
    lines.push(`Steps logged today: ${input.stepsCount.toLocaleString()}.`);
  }
  if (lines.length === 0) {
    lines.push('What stood out most from today before winding down?');
  }

  const parsedTitle = input.photos.length > 0 ? 'Evening Photo Draft' : 'Evening Check-In';

  return {
    date: input.date,
    title: parsedTitle,
    bodyText: lines.join('\n'),
    photos: input.photos.slice(0, 8),
    placeName,
    latitude: firstWithCoords?.latitude ?? null,
    longitude: firstWithCoords?.longitude ?? null,
    cachedWeather: input.cachedWeather ?? null,
    stepsCount: input.stepsCount ?? null,
  };
}

export async function getOptionalTodayStepsIfPermitted(): Promise<number | null> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;
  try {
    // Capability-checked optional dependency (`expo-sensors` is omitted from Expo Go minimal bundle)
    const sensorsMod = await import('expo-sensors' as string).catch(() => null);
    const Pedometer = (sensorsMod as { Pedometer?: { isAvailableAsync: () => Promise<boolean>; getStepCountAsync: (s: Date, e: Date) => Promise<{ steps: number }> } } | null)?.Pedometer;
    if (!Pedometer) return null;
    const avail = await Pedometer.isAvailableAsync();
    if (!avail) return null;
    const now = new Date();
    const res = await Pedometer.getStepCountAsync(startOfDay(now), now);
    return typeof res?.steps === 'number' ? res.steps : null;
  } catch {
    return null;
  }
}

export async function scanTodayMediaForDraft(
  targetDate: Date = new Date(),
): Promise<{ permissionGranted: boolean; photos: DayDraftPhoto[] }> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return { permissionGranted: false, photos: [] };
  }
  try {
    const perm = await MediaLibrary.requestPermissionsAsync();
    if (!perm.granted) {
      return { permissionGranted: false, photos: [] };
    }
    const createdAfter = startOfDay(targetDate).getTime();
    const createdBefore = endOfDay(targetDate).getTime();
    const assets = await MediaLibrary.getAssetsAsync({
      mediaType: 'photo',
      createdAfter,
      createdBefore,
      first: 8,
      sortBy: [['creationTime', false]],
    });

    const photos: DayDraftPhoto[] = [];
    for (const asset of assets.assets) {
      let lat: number | null = null;
      let lng: number | null = null;
      try {
        const info = await MediaLibrary.getAssetInfoAsync(asset.id);
        if (info.location && typeof info.location.latitude === 'number') {
          lat = info.location.latitude;
          lng = info.location.longitude;
        }
      } catch {
        // Skip EXIF on asset error
      }
      photos.push({
        id: asset.id,
        uri: asset.uri,
        filename: asset.filename,
        creationTime: asset.creationTime,
        latitude: lat,
        longitude: lng,
      });
    }
    return { permissionGranted: true, photos };
  } catch {
    return { permissionGranted: false, photos: [] };
  }
}

export async function saveDayDraftAsEntry(
  draft: DayDraftAssembly,
  db: ILocalDb = localDb,
): Promise<string> {
  const now = new Date().toISOString();
  const repo = new LocalMemoryRepository(db);
  const existing = await repo.getMemoryByDate(draft.date);
  const memoryId = existing?.id ?? crypto.generateUUID();

  await repo.saveMemory({
    id: memoryId,
    owner_id: 'local-user',
    date: draft.date,
    title: existing?.title || draft.title,
    mood: existing?.mood ?? 'calm',
    place_name: existing?.place_name || draft.placeName,
    latitude: existing?.latitude ?? draft.latitude,
    longitude: existing?.longitude ?? draft.longitude,
    is_highlight: existing?.is_highlight ?? false,
    is_pinned: existing?.is_pinned ?? false,
    sync_status: 'synced',
    created_at: existing?.created_at ?? now,
    updated_at: now,
  });

  const existingItems = await repo.getItemsByMemoryId(memoryId);
  let orderIdx = existingItems.length;

  await repo.saveItem({
    id: crypto.generateUUID(),
    memory_id: memoryId,
    item_type: 'text',
    text_content: draft.bodyText,
    media_path: null,
    latitude: null,
    longitude: null,
    place_name: null,
    order_index: orderIdx++,
    sync_status: 'synced',
    created_at: now,
    updated_at: now,
  });

  for (const photo of draft.photos) {
    await repo.saveItem({
      id: crypto.generateUUID(),
      memory_id: memoryId,
      item_type: 'photo',
      text_content: photo.filename || 'From Day Draft',
      media_path: photo.uri,
      latitude: photo.latitude ?? null,
      longitude: photo.longitude ?? null,
      place_name: draft.placeName,
      media_source: 'external_gallery',
      external_asset_id: photo.id,
      order_index: orderIdx++,
      sync_status: 'synced',
      created_at: now,
      updated_at: now,
    });
  }

  return memoryId;
}

export async function loadDayDraftSettings(db: ILocalDb = localDb): Promise<DayDraftSettings> {
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM local_app_settings WHERE key = ?`,
    [SETTING_DAY_DRAFT],
  );
  if (row?.value) {
    try {
      return JSON.parse(row.value) as DayDraftSettings;
    } catch {
      // fallback
    }
  }
  return {
    enabled: false,
    hour: 21,
    minute: 0,
    includeSteps: false,
    cachedWeatherLabel: null,
  };
}

export async function saveDayDraftSettings(
  settings: DayDraftSettings,
  db: ILocalDb = localDb,
): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO local_app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
    [SETTING_DAY_DRAFT, JSON.stringify(settings), new Date().toISOString()],
  );
  if (settings.enabled && notifications.scheduleIdentifiedDailyNotificationAsync) {
    await notifications.scheduleIdentifiedDailyNotificationAsync(
      settings.hour,
      settings.minute,
      'Your Evening Day Draft is ready',
      'Tap to review today’s photos and keep, edit, or discard your draft.',
      { route: '/retention' },
    );
  }
}

// --- 3.11 Time Map Pings (Opt-in Local Geofences) ---

export interface JournalPlaceRegion {
  identifier: string;
  placeName: string;
  latitude: number;
  longitude: number;
  radius: number;
  entryCount: number;
}

export const TIMEMAP_GEOFENCE_TASK = 'TAPADAY_TIMEMAP_GEOFENCE';

export function getPlatformGeofenceLimit(): number {
  return Platform.OS === 'ios' ? 20 : 100;
}

export function isTimeMapGeofenceSupported(): boolean {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return false;
  return typeof (Location as unknown as { startGeofencingAsync?: unknown }).startGeofencingAsync === 'function';
}

/**
 * Computes top places by entry frequency, clamped to platform geofence limits
 * (20 on iOS, 100 on Android). Deduplicates close coordinates (~250m grid).
 */
export function computeTopJournalRegions(
  memories: LocalMemory[],
  itemsByMemoryId: Map<string, LocalMemoryItem[]>,
  maxRegions: number = getPlatformGeofenceLimit(),
): JournalPlaceRegion[] {
  const buckets = new Map<string, JournalPlaceRegion>();

  for (const m of memories) {
    const items = itemsByMemoryId.get(m.id) ?? [];
    const lat = m.latitude ?? items.find((i) => typeof i.latitude === 'number')?.latitude ?? null;
    const lng = m.longitude ?? items.find((i) => typeof i.longitude === 'number')?.longitude ?? null;
    const placeName =
      m.place_name || items.find((i) => i.place_name)?.place_name || null;

    if (typeof lat !== 'number' || typeof lng !== 'number' || !placeName) continue;

    // Group roughly within ~250m
    const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.entryCount++;
    } else {
      buckets.set(key, {
        identifier: `tapaday-place-${key}`,
        placeName,
        latitude: lat,
        longitude: lng,
        radius: 150,
        entryCount: 1,
      });
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => b.entryCount - a.entryCount)
    .slice(0, Math.max(0, maxRegions));
}

export async function getTimeMapOptIn(db: ILocalDb = localDb): Promise<boolean> {
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM local_app_settings WHERE key = ?`,
    [SETTING_TIMEMAP_OPTIN],
  );
  return row?.value === 'true';
}

export async function configureTimeMapPings(params: {
  enabled: boolean;
  regions: JournalPlaceRegion[];
  db?: ILocalDb;
}): Promise<{ ok: boolean; registeredCount: number; message: string }> {
  const db = params.db ?? localDb;
  await db.runAsync(
    `INSERT OR REPLACE INTO local_app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
    [SETTING_TIMEMAP_OPTIN, params.enabled ? 'true' : 'false', new Date().toISOString()],
  );

  if (!params.enabled) {
    try {
      const loc = Location as unknown as {
        stopGeofencingAsync?: (task: string) => Promise<void>;
        hasStartedGeofencingAsync?: (task: string) => Promise<boolean>;
      };
      if (loc.hasStartedGeofencingAsync && loc.stopGeofencingAsync) {
        const active = await loc.hasStartedGeofencingAsync(TIMEMAP_GEOFENCE_TASK);
        if (active) await loc.stopGeofencingAsync(TIMEMAP_GEOFENCE_TASK);
      }
    } catch {
      // Ignore cleanup errors
    }
    return { ok: true, registeredCount: 0, message: 'Time Map pings turned off.' };
  }

  if (!isTimeMapGeofenceSupported()) {
    return {
      ok: false,
      registeredCount: 0,
      message: 'Geofencing requires a development or release build on Android/iOS.',
    };
  }

  try {
    const fg = await Location.requestForegroundPermissionsAsync();
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (!fg.granted || !bg.granted) {
      return {
        ok: false,
        registeredCount: 0,
        message: 'Background location permission is required for Time Map pings.',
      };
    }

    const capped = params.regions.slice(0, getPlatformGeofenceLimit());
    await db.runAsync(`DELETE FROM local_geofence_regions`);
    const now = new Date().toISOString();
    for (const r of capped) {
      await db.runAsync(
        `INSERT INTO local_geofence_regions (id, place_name, latitude, longitude, radius_m, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [r.identifier, r.placeName, r.latitude, r.longitude, r.radius, 1, now],
      );
    }

    if (capped.length > 0 && typeof Location.startGeofencingAsync === 'function') {
      await Location.startGeofencingAsync(
        TIMEMAP_GEOFENCE_TASK,
        capped.map((r) => ({
          identifier: r.identifier,
          latitude: r.latitude,
          longitude: r.longitude,
          radius: r.radius,
          notifyOnEnter: true,
          notifyOnExit: false,
        })),
      );
    }

    return {
      ok: true,
      registeredCount: capped.length,
      message: `Registered ${capped.length} local place region${capped.length === 1 ? '' : 's'} (limit ${getPlatformGeofenceLimit()}).`,
    };
  } catch {
    return {
      ok: false,
      registeredCount: 0,
      message: 'Background geofencing unavailable in this runtime (requires a dev build).',
    };
  }
}

export function formatHourMinuteLabel(hour: number, minute: number): string {
  const sample = new Date(2026, 0, 1, hour, minute, 0);
  return format(sample, 'h:mm a');
}
