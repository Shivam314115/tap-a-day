export interface IAppLock {
  isEnrolledAsync(): Promise<boolean>;
  authenticateAsync(promptMessage?: string): Promise<{ success: boolean; error?: string }>;
}

class DefaultAppLock implements IAppLock {
  async isEnrolledAsync(): Promise<boolean> {
    return true;
  }

  async authenticateAsync(promptMessage?: string): Promise<{ success: boolean; error?: string }> {
    return { success: true };
  }
}

export const appLock: IAppLock = new DefaultAppLock();
