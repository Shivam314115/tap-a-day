export interface IRunResult {
  lastInsertRowId: number;
  changes: number;
}

export interface ILocalDb {
  init(): Promise<void>;
  execAsync(query: string): Promise<void>;
  getAllAsync<T>(query: string, params?: unknown[]): Promise<T[]>;
  runAsync(query: string, params?: unknown[]): Promise<IRunResult>;
}

class DefaultLocalDb implements ILocalDb {
  async init(): Promise<void> {
    // Stub
  }

  async execAsync(query: string): Promise<void> {
    // Stub
  }

  async getAllAsync<T>(query: string, params?: unknown[]): Promise<T[]> {
    return [];
  }

  async runAsync(query: string, params?: unknown[]): Promise<IRunResult> {
    return {
      lastInsertRowId: 1,
      changes: 1,
    };
  }
}

export const localDb: ILocalDb = new DefaultLocalDb();
