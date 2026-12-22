/**
 * Interface-only contract for Bring-Your-Own-Cloud (BYOC) zero-knowledge encrypted backups.
 * Only client-encrypted archives (e.g., TADENC01 AES-GCM envelopes) may be passed across this boundary.
 */
export interface CloudBackupRemoteFile {
  id: string;
  name: string;
  createdAt: string;
  sizeBytes: number;
  sha256?: string;
}

export interface CloudBackupAuthStatus {
  isConfigured: boolean;
  isSignedIn: boolean;
  accountLabel?: string;
  scopeDescription: string;
}

export interface CloudBackupUploadMetadata {
  filename: string;
  createdAt: string;
  encrypted: true;
  sha256: string;
}

export interface CloudBackupProvider {
  readonly id: string;
  readonly displayName: string;
  getAuthStatus(): Promise<CloudBackupAuthStatus>;
  signIn(): Promise<{ ok: boolean; error?: string }>;
  signOut(): Promise<void>;
  uploadEncryptedBackup(
    encryptedEnvelopeBytes: Uint8Array,
    metadata: CloudBackupUploadMetadata,
  ): Promise<{ ok: boolean; file?: CloudBackupRemoteFile; error?: string }>;
  listBackups(): Promise<CloudBackupRemoteFile[]>;
  downloadEncryptedBackup(fileId: string): Promise<Uint8Array>;
  deleteBackup(fileId: string): Promise<void>;
}
