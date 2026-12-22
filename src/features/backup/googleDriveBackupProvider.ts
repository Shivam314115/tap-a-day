import {
  CloudBackupAuthStatus,
  CloudBackupProvider,
  CloudBackupRemoteFile,
  CloudBackupUploadMetadata,
} from '@/src/providers/CloudBackupProvider';
import { isEncryptedBackupEnvelope } from './encryptedZipCrypto';
import {
  uint8ArrayToBase64,
  base64ToUint8Array,
} from './zipBackupService';

export const GOOGLE_DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

export interface GoogleDriveTokenSource {
  isConfigured(): boolean;
  getAccessToken(): Promise<string | null>;
  getAccountEmail?(): Promise<string | null>;
  promptSignIn?(): Promise<{ ok: boolean; error?: string }>;
  revokeSignOut?(): Promise<void>;
}

const defaultUnconfiguredTokenSource: GoogleDriveTokenSource = {
  isConfigured: () =>
    Boolean((process.env.EXPO_PUBLIC_GOOGLE_DRIVE_CLIENT_ID ?? '').trim()),
  getAccessToken: async () => null,
  getAccountEmail: async () => null,
  promptSignIn: async () => ({
    ok: false,
    error:
      'Google Drive BYOC backup requires configuring EXPO_PUBLIC_GOOGLE_DRIVE_CLIENT_ID in a release build.',
  }),
  revokeSignOut: async () => {},
};

/**
 * Zero-knowledge BYOC provider targeting Google Drive's private `appDataFolder` scope.
 * Only encrypted `TADENC01` AES-GCM envelopes may be uploaded ($0 server storage cost).
 */
export class GoogleDriveAppDataProvider implements CloudBackupProvider {
  readonly id = 'google_drive_appdata';
  readonly displayName = 'Google Drive (Hidden AppData)';

  private readonly tokenSource: GoogleDriveTokenSource;
  private readonly fetchImpl: typeof fetch;

  constructor(options: {
    tokenSource?: GoogleDriveTokenSource;
    fetchImpl?: typeof fetch;
  } = {}) {
    this.tokenSource = options.tokenSource ?? defaultUnconfiguredTokenSource;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async getAuthStatus(): Promise<CloudBackupAuthStatus> {
    const isConfigured = this.tokenSource.isConfigured();
    const token = isConfigured ? await this.tokenSource.getAccessToken() : null;
    const email = token && this.tokenSource.getAccountEmail
      ? await this.tokenSource.getAccountEmail()
      : null;

    return {
      isConfigured,
      isSignedIn: Boolean(token),
      accountLabel: email ?? undefined,
      scopeDescription: `Restricted to ${GOOGLE_DRIVE_APPDATA_SCOPE} (app-private folder only)`,
    };
  }

  async signIn(): Promise<{ ok: boolean; error?: string }> {
    if (!this.tokenSource.promptSignIn) {
      return { ok: false, error: 'Google OAuth client is not configured.' };
    }
    return this.tokenSource.promptSignIn();
  }

  async signOut(): Promise<void> {
    if (this.tokenSource.revokeSignOut) {
      await this.tokenSource.revokeSignOut();
    }
  }

  async uploadEncryptedBackup(
    encryptedEnvelopeBytes: Uint8Array,
    metadata: CloudBackupUploadMetadata,
  ): Promise<{ ok: boolean; file?: CloudBackupRemoteFile; error?: string }> {
    if (!isEncryptedBackupEnvelope(encryptedEnvelopeBytes)) {
      return {
        ok: false,
        error: 'Refused to upload unencrypted backup: encrypt with a passphrase first.',
      };
    }

    const token = await this.tokenSource.getAccessToken();
    if (!token) {
      return { ok: false, error: 'Not signed in to Google Drive AppData.' };
    }

    const boundary = `tapaday_boundary_${Date.now()}`;
    const driveMeta = JSON.stringify({
      name: metadata.filename,
      parents: ['appDataFolder'],
      appProperties: {
        tapadaySha256: metadata.sha256,
        encrypted: 'true',
      },
    });
    const bodyBase64 = uint8ArrayToBase64(encryptedEnvelopeBytes);
    const multipartBody = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      driveMeta,
      `--${boundary}`,
      'Content-Type: application/octet-stream',
      'Content-Transfer-Encoding: base64',
      '',
      bodyBase64,
      `--${boundary}--`,
    ].join('\r\n');

    const res = await this.fetchImpl(DRIVE_UPLOAD_API, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    });

    if (!res.ok) {
      return { ok: false, error: `Google Drive upload failed (HTTP ${res.status}).` };
    }

    const json = (await res.json()) as { id?: string; name?: string; createdTime?: string };
    return {
      ok: true,
      file: {
        id: json.id ?? 'remote-file',
        name: json.name ?? metadata.filename,
        createdAt: json.createdTime ?? metadata.createdAt,
        sizeBytes: encryptedEnvelopeBytes.length,
        sha256: metadata.sha256,
      },
    };
  }

  async listBackups(): Promise<CloudBackupRemoteFile[]> {
    const token = await this.tokenSource.getAccessToken();
    if (!token) return [];

    const url =
      `${DRIVE_FILES_API}?spaces=appDataFolder` +
      `&fields=files(id,name,modifiedTime,size,appProperties)` +
      `&orderBy=modifiedTime desc&pageSize=20`;
    const res = await this.fetchImpl(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];

    const json = (await res.json()) as {
      files?: {
        id: string;
        name: string;
        modifiedTime?: string;
        size?: string | number;
        appProperties?: Record<string, string>;
      }[];
    };
    return (json.files ?? []).map((f) => ({
      id: f.id,
      name: f.name,
      createdAt: f.modifiedTime ?? new Date().toISOString(),
      sizeBytes: Number(f.size ?? 0),
      sha256: f.appProperties?.tapadaySha256,
    }));
  }

  async downloadEncryptedBackup(fileId: string): Promise<Uint8Array> {
    const token = await this.tokenSource.getAccessToken();
    if (!token) {
      throw new Error('Not signed in to Google Drive AppData.');
    }

    const res = await this.fetchImpl(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error(`Google Drive download failed (HTTP ${res.status}).`);
    }

    if (typeof res.arrayBuffer === 'function') {
      return new Uint8Array(await res.arrayBuffer());
    }
    const text = await res.text();
    return base64ToUint8Array(text);
  }

  async deleteBackup(fileId: string): Promise<void> {
    const token = await this.tokenSource.getAccessToken();
    if (!token) return;
    await this.fetchImpl(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  }
}
