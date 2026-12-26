import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import { ILocalDb, localDb } from '@/src/platform/localDb';
import { crypto } from '@/src/platform/crypto';
import { uint8ArrayToBase64 } from '@/src/features/backup/zipBackupService';
import {
  BespokePhotoPayload,
  BespokeScrapbookPayload,
  computePhotoOrientation,
  generateAndShareScrapbookFromPayload,
  pickTopDominantSwatches,
  resolveScrapbookEndpoint,
  ScrapbookGenerationStage,
} from '@/src/features/exports/collectionScrapbookService';
import { extractDominantColorFromImageUri } from '@/src/features/exports/yearColorsAndPdf';
import {
  base64UrlToBytes,
  decryptMediaBlob,
  deleteTripGroupKey,
  encryptMediaFile,
  generateTripGroupKey,
  loadTripGroupKey,
  storeTripGroupKey,
} from './tripCrypto';

export interface LocalSharedGroup {
  id: string;
  name: string;
  symmetric_key_ref: string;
  created_at: string;
  expires_at: string;
  status: 'active' | 'expired' | 'left';
}

export interface LocalSharedMember {
  group_id: string;
  member_id: string;
  display_name: string;
  joined_at: string;
}

export interface LocalSharedTransfer {
  transfer_id: string;
  group_id: string;
  sender_member_id: string;
  local_media_uri: string | null;
  direction: 'outgoing' | 'incoming';
  status: 'pending' | 'uploaded' | 'downloaded' | 'acked' | 'expired';
  created_at: string;
}

export interface ParsedTripInvite {
  groupId: string;
  relayUrl: string;
  keyBase64Url: string;
  name?: string;
}

const KEY_TRIP_LOCAL_MEMBER = 'shared_trip_member_map_v1';
const KEY_TRIP_RELAY_URL_MAP = 'shared_trip_relay_map_v1';

export function buildTripInviteUri(params: {
  groupId: string;
  relayUrl: string;
  keyBase64Url: string;
  name?: string;
}): string {
  const cleanRelay = params.relayUrl.trim().replace(/\/+$/, '');
  const queryParts = [
    `g=${encodeURIComponent(params.groupId)}`,
    `s=${encodeURIComponent(cleanRelay)}`,
  ];
  if (params.name?.trim()) {
    queryParts.push(`n=${encodeURIComponent(params.name.trim())}`);
  }
  return `tapaday://trip?${queryParts.join('&')}#k=${encodeURIComponent(params.keyBase64Url)}`;
}

export function parseTripInviteUri(rawUri: string): ParsedTripInvite {
  const trimmed = rawUri.trim();
  if (!trimmed.toLowerCase().startsWith('tapaday://trip')) {
    throw new Error('Invalid invite link. Expected a tapaday://trip QR or invite URL.');
  }

  const hashIdx = trimmed.indexOf('#');
  const beforeHash = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
  const fragment = hashIdx >= 0 ? trimmed.slice(hashIdx + 1) : '';
  const queryIdx = beforeHash.indexOf('?');
  const queryStr = queryIdx >= 0 ? beforeHash.slice(queryIdx + 1) : '';

  const parseKv = (segment: string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const pair of segment.split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      if (eq <= 0) continue;
      const k = decodeURIComponent(pair.slice(0, eq));
      const v = decodeURIComponent(pair.slice(eq + 1));
      out[k] = v;
    }
    return out;
  };

  const query = parseKv(queryStr);
  const frag = parseKv(fragment);
  const groupId = (query.g || '').trim();
  const relayUrl = (query.s || '').trim().replace(/\/+$/, '');
  const keyBase64Url = (frag.k || '').trim();

  if (!groupId || !relayUrl || !keyBase64Url) {
    throw new Error('Incomplete trip QR invite (missing group, relay URL, or E2EE key).');
  }
  const keyBytes = base64UrlToBytes(keyBase64Url);
  if (keyBytes.length !== 32) {
    throw new Error('Invalid E2EE trip key in QR code.');
  }

  return {
    groupId,
    relayUrl,
    keyBase64Url,
    name: query.n?.trim() || undefined,
  };
}

async function readSettingMap(settingKey: string, db: ILocalDb): Promise<Record<string, string>> {
  try {
    const row = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM local_app_settings WHERE key = ?`,
      [settingKey],
    );
    return row?.value ? (JSON.parse(row.value) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

async function writeSettingMapEntry(
  settingKey: string,
  entryKey: string,
  entryValue: string,
  db: ILocalDb,
): Promise<void> {
  const map = await readSettingMap(settingKey, db);
  map[entryKey] = entryValue;
  await db.runAsync(
    `INSERT OR REPLACE INTO local_app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
    [settingKey, JSON.stringify(map), new Date().toISOString()],
  );
}

export async function getLocalMemberIdForGroup(
  groupId: string,
  db: ILocalDb = localDb,
): Promise<string | null> {
  const map = await readSettingMap(KEY_TRIP_LOCAL_MEMBER, db);
  return map[groupId] ?? null;
}

export async function getStoredRelayUrlForGroup(
  groupId: string,
  db: ILocalDb = localDb,
): Promise<string | null> {
  const map = await readSettingMap(KEY_TRIP_RELAY_URL_MAP, db);
  return map[groupId] ?? null;
}

async function resolveTripRelayConnection(
  groupId: string,
  explicitRelayUrl: string | undefined,
  db: ILocalDb,
): Promise<{ relayUrl: string; apiToken: string }> {
  const endpoint = await resolveScrapbookEndpoint({});
  if (explicitRelayUrl && explicitRelayUrl.trim()) {
    return {
      relayUrl: explicitRelayUrl.trim().replace(/\/+$/, ''),
      apiToken: endpoint.apiToken,
    };
  }
  const stored = await getStoredRelayUrlForGroup(groupId, db);
  if (stored) {
    return { relayUrl: stored, apiToken: endpoint.apiToken };
  }
  if (!endpoint.serviceUrl) {
    throw new Error('Ephemeral relay URL is unavailable. Configure it in Settings > Advanced.');
  }
  return { relayUrl: endpoint.serviceUrl, apiToken: endpoint.apiToken };
}

function buildRelayHeaders(apiToken: string, isJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (isJson) headers['Content-Type'] = 'application/json';
  if (apiToken.trim()) headers.Authorization = `Bearer ${apiToken.trim()}`;
  return headers;
}

function getSharedTripMediaDir(groupId: string): string {
  const base = FileSystem.documentDirectory || 'file:///tmp/';
  const safeId = groupId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${base}tapaday_media/shared/${safeId}/`;
}

async function ensureDirExists(dirUri: string): Promise<void> {
  try {
    const info = await FileSystem.getInfoAsync(dirUri);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(dirUri, { intermediates: true });
    }
  } catch {
    // Ignore in virtual/test filesystem mocks
  }
}

export async function listSharedTripGroups(
  db: ILocalDb = localDb,
): Promise<LocalSharedGroup[]> {
  const rows = await db.getAllAsync<LocalSharedGroup>(
    `SELECT * FROM local_shared_groups ORDER BY created_at DESC`,
  );
  return rows.filter((g) => g.status !== 'left');
}

export async function listMembersForGroup(
  groupId: string,
  db: ILocalDb = localDb,
): Promise<LocalSharedMember[]> {
  const rows = await db.getAllAsync<LocalSharedMember>(
    `SELECT * FROM local_shared_group_members WHERE group_id = ?`,
    [groupId],
  );
  return rows.filter((r) => r.group_id === groupId);
}

export async function listTransfersForGroup(
  groupId: string,
  db: ILocalDb = localDb,
): Promise<LocalSharedTransfer[]> {
  const rows = await db.getAllAsync<LocalSharedTransfer>(
    `SELECT * FROM local_shared_transfers WHERE group_id = ?`,
    [groupId],
  );
  return rows
    .filter((r) => r.group_id === groupId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function createSharedTripGroup(
  options: {
    name: string;
    displayName?: string;
    relayUrl?: string;
    ttlSeconds?: number;
  },
  db: ILocalDb = localDb,
): Promise<{
  group: LocalSharedGroup;
  memberId: string;
  inviteUri: string;
  relayUrl: string;
}> {
  const cleanName = options.name.trim() || 'Shared Trip';
  const cleanDisplay = options.displayName?.trim() || 'Organizer';
  const { serviceUrl: defaultServiceUrl, apiToken } = await resolveScrapbookEndpoint({});
  const relayUrl = (options.relayUrl || defaultServiceUrl).trim().replace(/\/+$/, '');
  if (!relayUrl) {
    throw new Error('Relay URL is unavailable. Configure EXPO_PUBLIC_SCRAPBOOK_API_URL or Settings > Advanced.');
  }

  const keyB64Url = await generateTripGroupKey();
  const creatorMemberId = crypto.generateUUID();

  const res = await fetch(`${relayUrl}/v1/relay/groups`, {
    method: 'POST',
    headers: buildRelayHeaders(apiToken, true),
    body: JSON.stringify({
      name: cleanName,
      ttl_seconds: options.ttlSeconds ?? 7 * 24 * 3600,
      creator_member_id: creatorMemberId,
      creator_display_name: cleanDisplay,
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(detail ? `Could not create shared trip (${res.status}): ${detail}` : `HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    group_id: string;
    expires_at_iso?: string;
    creator_member_id?: string;
  };
  const groupId = data.group_id;
  const memberId = data.creator_member_id || creatorMemberId;
  const keyRef = await storeTripGroupKey(groupId, keyB64Url);
  const nowIso = new Date().toISOString();
  const expiresAtIso =
    data.expires_at_iso || new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

  await db.runAsync(
    `INSERT OR REPLACE INTO local_shared_groups (id, name, symmetric_key_ref, created_at, expires_at, status) VALUES (?, ?, ?, ?, ?, ?)`,
    [groupId, cleanName, keyRef, nowIso, expiresAtIso, 'active'],
  );
  await db.runAsync(
    `INSERT OR REPLACE INTO local_shared_group_members (group_id, member_id, display_name, joined_at) VALUES (?, ?, ?, ?)`,
    [groupId, memberId, cleanDisplay, nowIso],
  );
  await writeSettingMapEntry(KEY_TRIP_LOCAL_MEMBER, groupId, memberId, db);
  await writeSettingMapEntry(KEY_TRIP_RELAY_URL_MAP, groupId, relayUrl, db);

  const inviteUri = buildTripInviteUri({
    groupId,
    relayUrl,
    keyBase64Url: keyB64Url,
    name: cleanName,
  });

  return {
    group: {
      id: groupId,
      name: cleanName,
      symmetric_key_ref: keyRef,
      created_at: nowIso,
      expires_at: expiresAtIso,
      status: 'active',
    },
    memberId,
    inviteUri,
    relayUrl,
  };
}

export async function joinSharedTripFromInvite(
  options: {
    inviteUri: string;
    displayName?: string;
  },
  db: ILocalDb = localDb,
): Promise<{
  group: LocalSharedGroup;
  memberId: string;
  syncedCount: number;
}> {
  const parsed = parseTripInviteUri(options.inviteUri);
  const cleanDisplay = options.displayName?.trim() || 'Traveler';
  const memberId = crypto.generateUUID();
  const { apiToken } = await resolveScrapbookEndpoint({});

  const res = await fetch(`${parsed.relayUrl}/v1/relay/groups/${parsed.groupId}/join`, {
    method: 'POST',
    headers: buildRelayHeaders(apiToken, true),
    body: JSON.stringify({
      member_id: memberId,
      display_name: cleanDisplay,
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(detail ? `Could not join shared trip (${res.status}): ${detail}` : `HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    name?: string;
    expires_at_iso?: string;
    member_id?: string;
  };
  const finalMemberId = data.member_id || memberId;
  const groupName = data.name || parsed.name || 'Shared Trip';
  const keyRef = await storeTripGroupKey(parsed.groupId, parsed.keyBase64Url);
  const nowIso = new Date().toISOString();
  const expiresAtIso =
    data.expires_at_iso || new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

  await db.runAsync(
    `INSERT OR REPLACE INTO local_shared_groups (id, name, symmetric_key_ref, created_at, expires_at, status) VALUES (?, ?, ?, ?, ?, ?)`,
    [parsed.groupId, groupName, keyRef, nowIso, expiresAtIso, 'active'],
  );
  await db.runAsync(
    `INSERT OR REPLACE INTO local_shared_group_members (group_id, member_id, display_name, joined_at) VALUES (?, ?, ?, ?)`,
    [parsed.groupId, finalMemberId, cleanDisplay, nowIso],
  );
  await writeSettingMapEntry(KEY_TRIP_LOCAL_MEMBER, parsed.groupId, finalMemberId, db);
  await writeSettingMapEntry(KEY_TRIP_RELAY_URL_MAP, parsed.groupId, parsed.relayUrl, db);

  const synced = await syncSharedTripPendingItems(parsed.groupId, parsed.relayUrl, db).catch(() => ({
    downloaded: 0,
  }));

  return {
    group: {
      id: parsed.groupId,
      name: groupName,
      symmetric_key_ref: keyRef,
      created_at: nowIso,
      expires_at: expiresAtIso,
      status: 'active',
    },
    memberId: finalMemberId,
    syncedCount: synced.downloaded,
  };
}

export async function uploadPhotoToSharedTrip(
  options: {
    groupId: string;
    localMediaUri: string;
    mimeType?: string;
    recipientMemberIds?: string[];
    relayUrl?: string;
  },
  db: ILocalDb = localDb,
): Promise<{ transferId: string; sizeBytes: number }> {
  const [keyB64Url, memberId, conn] = await Promise.all([
    loadTripGroupKey(options.groupId),
    getLocalMemberIdForGroup(options.groupId, db),
    resolveTripRelayConnection(options.groupId, options.relayUrl, db),
  ]);
  const { relayUrl, apiToken } = conn;
  if (!keyB64Url) {
    throw new Error('Missing E2EE encryption key for this shared trip.');
  }
  if (!memberId) {
    throw new Error('Local member identity missing for this shared trip.');
  }

  const encrypted = await encryptMediaFile(options.localMediaUri, keyB64Url);
  const res = await fetch(`${relayUrl}/v1/relay/groups/${options.groupId}/upload`, {
    method: 'POST',
    headers: buildRelayHeaders(apiToken, true),
    body: JSON.stringify({
      sender_member_id: memberId,
      ciphertext_b64: encrypted.ciphertextB64,
      iv_b64: encrypted.ivB64,
      auth_tag_b64: encrypted.authTagB64,
      mime_type: options.mimeType || 'image/jpeg',
      recipient_member_ids: options.recipientMemberIds,
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(detail ? `Encrypted upload failed (${res.status}): ${detail}` : `HTTP ${res.status}`);
  }
  const data = (await res.json()) as { transfer_id: string };
  await db.runAsync(
    `INSERT OR REPLACE INTO local_shared_transfers (transfer_id, group_id, sender_member_id, local_media_uri, direction, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      data.transfer_id,
      options.groupId,
      memberId,
      options.localMediaUri,
      'outgoing',
      'uploaded',
      new Date().toISOString(),
    ],
  );
  return { transferId: data.transfer_id, sizeBytes: encrypted.sizeBytes };
}

export async function syncSharedTripPendingItems(
  groupId: string,
  explicitRelayUrl?: string,
  db: ILocalDb = localDb,
): Promise<{ downloaded: number }> {
  const [keyB64Url, memberId, conn] = await Promise.all([
    loadTripGroupKey(groupId),
    getLocalMemberIdForGroup(groupId, db),
    resolveTripRelayConnection(groupId, explicitRelayUrl, db),
  ]);
  const { relayUrl, apiToken } = conn;
  if (!keyB64Url || !memberId) {
    throw new Error('Cannot sync trip: missing local key or member ID.');
  }

  const reqHeaders = buildRelayHeaders(apiToken);
  const pendingRes = await fetch(
    `${relayUrl}/v1/relay/groups/${groupId}/pending?member_id=${encodeURIComponent(memberId)}`,
    Object.keys(reqHeaders).length > 0 ? { headers: reqHeaders } : undefined,
  );
  if (!pendingRes.ok) {
    const detail = await pendingRes.text().catch(() => '');
    throw new Error(detail ? `Relay sync failed (${pendingRes.status}): ${detail}` : `HTTP ${pendingRes.status}`);
  }
  const pendingBody = (await pendingRes.json()) as {
    items?: {
      transfer_id: string;
      sender_member_id: string;
      iv_b64: string;
      auth_tag_b64: string;
      mime_type?: string;
    }[];
  };
  const items = pendingBody.items ?? [];
  if (items.length === 0) return { downloaded: 0 };

  const mediaDir = getSharedTripMediaDir(groupId);
  await ensureDirExists(mediaDir);

  let downloaded = 0;
  for (const item of items) {
    const itemRes = await fetch(
      `${relayUrl}/v1/relay/items/${item.transfer_id}`,
      Object.keys(reqHeaders).length > 0 ? { headers: reqHeaders } : undefined,
    );
    if (!itemRes.ok) continue;

    const ctBuffer = await itemRes.arrayBuffer();
    const ivB64 = itemRes.headers.get('x-relay-iv') || item.iv_b64;
    const tagB64 = itemRes.headers.get('x-relay-auth-tag') || item.auth_tag_b64;
    const plainBytes = await decryptMediaBlob(
      new Uint8Array(ctBuffer),
      ivB64,
      tagB64,
      keyB64Url,
    );

    const ext = (item.mime_type || '').includes('png') ? 'png' : 'jpg';
    const localUri = `${mediaDir}${item.transfer_id}.${ext}`;
    await FileSystem.writeAsStringAsync(localUri, uint8ArrayToBase64(plainBytes), {
      encoding: FileSystem.EncodingType.Base64,
    });

    await db.runAsync(
      `INSERT OR REPLACE INTO local_shared_transfers (transfer_id, group_id, sender_member_id, local_media_uri, direction, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        item.transfer_id,
        groupId,
        item.sender_member_id,
        localUri,
        'incoming',
        'downloaded',
        new Date().toISOString(),
      ],
    );

    const ackRes = await fetch(`${relayUrl}/v1/relay/items/${item.transfer_id}/ack`, {
      method: 'POST',
      headers: buildRelayHeaders(apiToken, true),
      body: JSON.stringify({ member_id: memberId }),
    });
    if (ackRes.ok) {
      await db.runAsync(
        `UPDATE local_shared_transfers SET status = ? WHERE transfer_id = ?`,
        ['acked', item.transfer_id],
      );
    }
    downloaded++;
  }

  return { downloaded };
}

export async function getInviteUriForExistingGroup(
  groupId: string,
  db: ILocalDb = localDb,
): Promise<string | null> {
  const [groups, keyB64Url, relayUrl] = await Promise.all([
    listSharedTripGroups(db),
    loadTripGroupKey(groupId),
    getStoredRelayUrlForGroup(groupId, db),
  ]);
  const group = groups.find((g) => g.id === groupId);
  if (!group || !keyB64Url || !relayUrl) return null;
  return buildTripInviteUri({
    groupId,
    relayUrl,
    keyBase64Url: keyB64Url,
    name: group.name,
  });
}

export async function createSharedTripMagazine(
  groupId: string,
  options: {
    editionSubtitle?: string;
    styleHint?: string;
    printBleed?: boolean;
    serviceUrl?: string;
    apiToken?: string;
    onStage?: (stage: ScrapbookGenerationStage) => void;
    db?: ILocalDb;
  } = {},
): Promise<{ uri: string; photoCount: number }> {
  const db = options.db ?? localDb;
  options.onStage?.('preparing');
  const [groups, transfers, members] = await Promise.all([
    listSharedTripGroups(db),
    listTransfersForGroup(groupId, db),
    listMembersForGroup(groupId, db),
  ]);
  const group = groups.find((g) => g.id === groupId);
  if (!group) {
    throw new Error('Shared trip group not found.');
  }

  const photoTransfers = transfers.filter((t) => Boolean(t.local_media_uri)).slice(0, 12);
  if (photoTransfers.length === 0) {
    throw new Error('Add or sync at least one shared photo before creating a Trip Magazine.');
  }

  const memberNameById = new Map(members.map((m) => [m.member_id, m.display_name]));
  const photos: BespokePhotoPayload[] = [];
  const colorCandidates: (string | null)[] = [];

  for (const t of photoTransfers) {
    try {
      const manipulated = await ImageManipulator.manipulateAsync(
        t.local_media_uri!,
        [{ resize: { width: 1024 } }],
        { compress: 0.78, format: ImageManipulator.SaveFormat.JPEG },
      );
      const b64 = await FileSystem.readAsStringAsync(manipulated.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const color = await extractDominantColorFromImageUri(t.local_media_uri!).catch(() => null);
      if (color?.hex) colorCandidates.push(color.hex);
      const senderName = memberNameById.get(t.sender_member_id) || 'Shared Frame';

      if (b64) {
        photos.push({
          id: t.transfer_id,
          memory_id: `trip_${t.created_at.slice(0, 10)}`,
          caption: `Shared by ${senderName}`,
          dominant_color: color?.hex ?? null,
          width: manipulated.width,
          height: manipulated.height,
          orientation: computePhotoOrientation(manipulated.width, manipulated.height),
          mime_type: 'image/jpeg',
          base64_data: b64,
        });
      }
    } catch {
      // Skip unreadable cached photo
    }
  }

  if (photos.length === 0) {
    throw new Error('Could not read local shared photos to compose magazine.');
  }

  const memberNames = [...new Set(members.map((m) => m.display_name))];
  const uniqueDates = [...new Set(photoTransfers.map((t) => t.created_at.slice(0, 10)))].sort();
  const payload: BespokeScrapbookPayload = {
    collection_id: group.id,
    collection_name: group.name,
    edition_subtitle: options.editionSubtitle || 'Shared Trip Capsule',
    style_hint:
      options.styleHint ||
      'Travel Field Notes with collaborative Polaroid frames and shared trip memories',
    dominant_swatches: pickTopDominantSwatches(colorCandidates, 5),
    print_bleed: Boolean(options.printBleed),
    memories: uniqueDates.map((date, idx) => ({
      id: `trip_${date}`,
      date,
      title: idx === 0 ? `${group.name} · Day ${idx + 1}` : `Trip Highlights · ${date}`,
      mood: 'happy',
      place_name: null,
      tags: ['shared-trip', ...memberNames.slice(0, 4)],
      notes: [
        `Captured together by ${memberNames.join(', ') || 'friends'} inside ${group.name}.`,
      ],
      is_highlight: idx === 0,
    })),
    photos,
  };

  const res = await generateAndShareScrapbookFromPayload(payload, {
    serviceUrl: options.serviceUrl,
    apiToken: options.apiToken,
    onStage: options.onStage,
  });

  return { uri: res.uri, photoCount: res.photoCount };
}

export async function fetchRemoteGroupRoster(
  groupId: string,
  explicitRelayUrl?: string,
  db: ILocalDb = localDb,
): Promise<LocalSharedMember[]> {
  try {
    const { relayUrl, apiToken } = await resolveTripRelayConnection(groupId, explicitRelayUrl, db);
    const headers = buildRelayHeaders(apiToken);
    const res = await fetch(
      `${relayUrl}/v1/relay/groups/${groupId}`,
      Object.keys(headers).length > 0 ? { headers } : undefined,
    );
    if (!res.ok) return await listMembersForGroup(groupId, db);
    const body = (await res.json()) as {
      members?: { member_id: string; display_name: string; joined_at_iso?: string }[];
    };
    if (Array.isArray(body.members)) {
      for (const m of body.members) {
        if (!m.member_id) continue;
        await db.runAsync(
          `INSERT OR REPLACE INTO local_shared_group_members (group_id, member_id, display_name, joined_at) VALUES (?, ?, ?, ?)`,
          [groupId, m.member_id, m.display_name || 'Traveler', m.joined_at_iso || new Date().toISOString()],
        );
      }
    }
  } catch {
    // Graceful offline fallback: keep local SQLite member list
  }
  return await listMembersForGroup(groupId, db);
}

export async function leaveSharedTripGroup(
  groupId: string,
  db: ILocalDb = localDb,
): Promise<void> {
  await deleteTripGroupKey(groupId);
  await db.runAsync(`UPDATE local_shared_groups SET status = ? WHERE id = ?`, ['left', groupId]);
  await db.runAsync(`DELETE FROM local_shared_transfers WHERE group_id = ?`, [groupId]);
}
