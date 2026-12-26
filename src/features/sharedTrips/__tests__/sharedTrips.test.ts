import React from 'react';
import { render } from '@testing-library/react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Sharing from 'expo-sharing';
import { ThemeProvider } from '@/src/theme';
import { QrCodeSvg } from '@/src/components';
import { InMemoryDatabase } from '@/src/platform/localDb/inMemoryDb';
import { runLocalMigrations } from '@/src/platform/localDb/migrations';
import {
  decryptMediaBlob,
  deleteTripGroupKey,
  encryptMediaBytes,
  generateTripGroupKey,
  loadTripGroupKey,
  storeTripGroupKey,
} from '../tripCrypto';
import {
  buildTripInviteUri,
  createSharedTripGroup,
  createSharedTripMagazine,
  joinSharedTripFromInvite,
  leaveSharedTripGroup,
  listSharedTripGroups,
  listTransfersForGroup,
  parseTripInviteUri,
  syncSharedTripPendingItems,
  uploadPhotoToSharedTrip,
} from '../sharedTripsService';
import { saveScrapbookServerConfig } from '@/src/features/exports/collectionScrapbookService';

describe('Shared Trip Capsules E2EE Crypto, Sync & Magazine (v2 Phase 3)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('generates 256-bit AES-GCM keys, stores them in SecureStore, and encrypts/decrypts roundtrip', async () => {
    const key = await generateTripGroupKey();
    await storeTripGroupKey('grp-1', key);
    expect(await loadTripGroupKey('grp-1')).toBe(key);

    const sample = new Uint8Array([10, 20, 30, 40, 50, 99, 120, 250]);
    const enc = await encryptMediaBytes(sample, key, { forcePureFallback: true });
    expect(enc.ciphertext).not.toEqual(sample);

    const dec = await decryptMediaBlob(enc.ciphertext, enc.ivB64, enc.authTagB64, key, {
      forcePureFallback: true,
    });
    expect(dec).toEqual(sample);

    // Wrong key or tampered auth tag must fail authentication
    const otherKey = await generateTripGroupKey();
    await expect(
      decryptMediaBlob(enc.ciphertext, enc.ivB64, enc.authTagB64, otherKey, {
        forcePureFallback: true,
      }),
    ).rejects.toThrow();

    await deleteTripGroupKey('grp-1');
    expect(await loadTripGroupKey('grp-1')).toBeNull();
  });

  it('builds and parses tapaday://trip invite QR URIs with key strictly in #k= fragment', async () => {
    const key = await generateTripGroupKey();
    const uri = buildTripInviteUri({
      groupId: 'trip-goa-9',
      relayUrl: 'https://relay.example.com/',
      keyBase64Url: key,
      name: 'Goa Retreat',
    });

    expect(uri.startsWith('tapaday://trip?')).toBe(true);
    expect(uri).toContain(`#k=${key}`);

    const parsed = parseTripInviteUri(uri);
    expect(parsed.groupId).toBe('trip-goa-9');
    expect(parsed.relayUrl).toBe('https://relay.example.com');
    expect(parsed.keyBase64Url).toBe(key);
    expect(parsed.name).toBe('Goa Retreat');

    expect(() => parseTripInviteUri('https://example.com/nope')).toThrow();
    expect(() => parseTripInviteUri('tapaday://trip?g=1&s=https://r.com#k=bad')).toThrow();
  });

  it('creates trip without sending key to relay, joins via invite, syncs + ACKs, and generates Shared Trip Magazine', async () => {
    const db = new InMemoryDatabase();
    await runLocalMigrations(db);
    await saveScrapbookServerConfig(
      { useCustomServer: true, customUrl: 'https://relay.example.com', customToken: '' },
      db,
    );

    const samplePlain = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const friendKey = await generateTripGroupKey();
    const friendEnc = await encryptMediaBytes(samplePlain, friendKey);

    const fetchCalls: { url: string; body?: string }[] = [];
    const originalFetch = global.fetch;
    const fakePdf = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52]);

    global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
      const bodyStr = typeof init?.body === 'string' ? init.body : undefined;
      fetchCalls.push({ url, body: bodyStr });

      if (url.endsWith('/v1/relay/groups')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            group_id: 'grp_relay_1',
            creator_member_id: 'creator_1',
            expires_at_iso: '2027-01-02T00:00:00Z',
          }),
        } as any;
      }
      if (url.endsWith('/join')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            group_id: 'grp_invite_2',
            name: 'Mountain Trip',
            member_id: 'peer_2',
            expires_at_iso: '2027-01-02T00:00:00Z',
          }),
        } as any;
      }
      if (url.endsWith('/upload')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ transfer_id: 'tx_up_1' }),
        } as any;
      }
      if (url.includes('/pending')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            items: [
              {
                transfer_id: 'tx_in_1',
                sender_member_id: 'friend_a',
                iv_b64: friendEnc.ivB64,
                auth_tag_b64: friendEnc.authTagB64,
                mime_type: 'image/jpeg',
              },
            ],
          }),
        } as any;
      }
      if (url.endsWith('/v1/relay/items/tx_in_1')) {
        return {
          ok: true,
          status: 200,
          headers: {
            get: (k: string) =>
              k.toLowerCase() === 'x-relay-iv'
                ? friendEnc.ivB64
                : k.toLowerCase() === 'x-relay-auth-tag'
                  ? friendEnc.authTagB64
                  : null,
          },
          arrayBuffer: async () => friendEnc.ciphertext.buffer,
        } as any;
      }
      if (url.endsWith('/ack')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ deleted: true, remaining_pending: 0 }),
        } as any;
      }
      if (url.endsWith('/v1/scrapbook/generate')) {
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => fakePdf.buffer,
        } as any;
      }
      return { ok: false, status: 404, text: async () => 'Not Found' } as any;
    }) as any;

    jest.spyOn(FileSystem, 'getInfoAsync').mockResolvedValue({ exists: true } as any);
    jest.spyOn(FileSystem, 'readAsStringAsync').mockResolvedValue('QUJDRA==');
    jest.spyOn(FileSystem, 'writeAsStringAsync').mockResolvedValue(undefined);
    jest
      .spyOn(ImageManipulator, 'manipulateAsync')
      .mockResolvedValue({ uri: 'file:///tmp/trip_1024.jpg', width: 1024, height: 768 });
    jest.spyOn(Sharing, 'isAvailableAsync').mockResolvedValue(true);
    jest.spyOn(Sharing, 'shareAsync').mockResolvedValue(undefined);

    try {
      // 1. Create group
      const created = await createSharedTripGroup(
        { name: 'Coast Trip', displayName: 'Shivam', relayUrl: 'https://relay.example.com' },
        db,
      );
      expect(created.group.id).toBe('grp_relay_1');
      // Key MUST never appear in relay POST /groups payload
      const createCall = fetchCalls.find((c) => c.url.endsWith('/v1/relay/groups'));
      const keyInStore = await loadTripGroupKey('grp_relay_1');
      expect(keyInStore).toBeTruthy();
      expect(createCall?.body).not.toContain(keyInStore!);

      // 2. Upload local encrypted photo
      const up = await uploadPhotoToSharedTrip(
        { groupId: 'grp_relay_1', localMediaUri: 'file:///tmp/mine.jpg', relayUrl: 'https://relay.example.com' },
        db,
      );
      expect(up.transferId).toBe('tx_up_1');

      // 3. Join another group via QR invite & auto-sync incoming E2EE photo
      const invite = buildTripInviteUri({
        groupId: 'grp_invite_2',
        relayUrl: 'https://relay.example.com',
        keyBase64Url: friendKey,
        name: 'Mountain Trip',
      });
      const joined = await joinSharedTripFromInvite({ inviteUri: invite, displayName: 'Bob' }, db);
      expect(joined.syncedCount).toBe(1);

      const transfers = await listTransfersForGroup('grp_invite_2', db);
      expect(transfers).toHaveLength(1);
      expect(transfers[0].status).toBe('acked');
      expect(transfers[0].local_media_uri).toContain('tapaday_media/shared/grp_invite_2/tx_in_1.jpg');

      // Verify explicit ACK was sent to relay
      expect(fetchCalls.some((c) => c.url.endsWith('/v1/relay/items/tx_in_1/ack'))).toBe(true);

      // 4. Generate Shared Trip Magazine PDF from synced photos
      const mag = await createSharedTripMagazine('grp_invite_2', {
        serviceUrl: 'https://relay.example.com',
        db,
      });
      expect(mag.photoCount).toBe(1);
      expect(Sharing.shareAsync).toHaveBeenCalled();

      // Suppress unused syncSharedTripPendingItems warning
      expect(typeof syncSharedTripPendingItems).toBe('function');

      // 5. Leaving a shared trip removes it from active groups and deletes its local E2EE key
      await leaveSharedTripGroup('grp_invite_2', db);
      const remainingGroups = await listSharedTripGroups(db);
      expect(remainingGroups.some((g) => g.id === 'grp_invite_2')).toBe(false);
      expect(await loadTripGroupKey('grp_invite_2')).toBeNull();
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('renders QrCodeSvg cleanly without crashing', async () => {
    const { getByLabelText } = await render(
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(QrCodeSvg, {
          value: 'tapaday://trip?g=abc&s=https://relay.example.com#k=key',
          accessibilityLabel: 'Test QR',
        }),
      ),
    );
    expect(getByLabelText('Test QR')).toBeTruthy();
  });
});
