/**
 * Interface-only contract for future explicit sharing extensions.
 * No cloud sharing, shared days, or friend circles are implemented.
 */
export interface SharePayload {
  title: string;
  text?: string;
  fileUri?: string;
  mimeType?: string;
}

export interface SharingProvider {
  readonly id: string;
  canShare(): Promise<boolean>;
  share(payload: SharePayload): Promise<{ completed: boolean }>;
}
