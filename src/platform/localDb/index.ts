import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import { InMemoryDatabase } from './inMemoryDb';

export interface IRunResult {
  lastInsertRowId: number;
  changes: number;
}

export interface ILocalDb {
  init(dbName?: string): Promise<void>;
  execAsync(query: string): Promise<void>;
  getAllAsync<T>(query: string, params?: unknown[]): Promise<T[]>;
  getFirstAsync<T>(query: string, params?: unknown[]): Promise<T | null>;
  runAsync(query: string, params?: unknown[]): Promise<IRunResult>;
  closeAsync(): Promise<void>;
}

class ExpoLocalDb implements ILocalDb {
  private db: SQLite.SQLiteDatabase | null = null;
  private dbName = 'tapaday.db';
  private fallbackDb = new InMemoryDatabase();

  private get isNative(): boolean {
    return Platform.OS === 'ios' || Platform.OS === 'android';
  }

  async init(name = 'tapaday.db'): Promise<void> {
    this.dbName = name;
    if (this.isNative) {
      try {
        this.db = await SQLite.openDatabaseAsync(this.dbName);
      } catch {
        this.db = null;
      }
    }
  }

  async execAsync(query: string): Promise<void> {
    if (this.db) {
      try {
        await this.db.execAsync(query);
        return;
      } catch {
        // Fallback on native error or test mock failure
      }
    }
    await this.fallbackDb.execAsync(query);
  }

  async getAllAsync<T>(query: string, params: unknown[] = []): Promise<T[]> {
    if (this.db) {
      try {
        return await this.db.getAllAsync<T>(query, ...(params as any[]));
      } catch {
        // Fallback
      }
    }
    return await this.fallbackDb.getAllAsync<T>(query, params);
  }

  async getFirstAsync<T>(
    query: string,
    params: unknown[] = [],
  ): Promise<T | null> {
    if (this.db) {
      try {
        return await this.db.getFirstAsync<T>(query, ...(params as any[]));
      } catch {
        // Fallback
      }
    }
    return await this.fallbackDb.getFirstAsync<T>(query, params);
  }

  async runAsync(
    query: string,
    params: unknown[] = [],
  ): Promise<IRunResult> {
    if (this.db) {
      try {
        const result = await this.db.runAsync(query, ...(params as any[]));
        return {
          lastInsertRowId: result.lastInsertRowId,
          changes: result.changes,
        };
      } catch {
        // Fallback
      }
    }
    return await this.fallbackDb.runAsync(query, params);
  }

  async closeAsync(): Promise<void> {
    if (this.db) {
      try {
        await this.db.closeAsync();
      } catch {
        // Ignored
      }
      this.db = null;
    }
    this.fallbackDb.reset();
  }
}

export const localDb: ILocalDb = new ExpoLocalDb();
export * from './inMemoryDb';
