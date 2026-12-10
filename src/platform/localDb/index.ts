import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import { InMemoryDatabase } from './inMemoryDb';

export interface IRunResult {
  lastInsertRowId: number;
  changes: number;
}

export type VaultNamespace = 'primary' | 'decoy';

export interface ILocalDb {
  init(dbName?: string): Promise<void>;
  setNamespace?(ns: VaultNamespace): Promise<void>;
  getNamespace?(): VaultNamespace;
  execAsync(query: string): Promise<void>;
  getAllAsync<T>(query: string, params?: unknown[]): Promise<T[]>;
  getFirstAsync<T>(query: string, params?: unknown[]): Promise<T | null>;
  runAsync(query: string, params?: unknown[]): Promise<IRunResult>;
  closeAsync(): Promise<void>;
}

class ExpoLocalDb implements ILocalDb {
  private db: SQLite.SQLiteDatabase | null = null;
  private namespace: VaultNamespace = 'primary';
  private dbName = 'tapaday.db';
  private primaryFallbackDb = new InMemoryDatabase();
  private decoyFallbackDb = new InMemoryDatabase();
  private initPromise: Promise<void> | null = null;

  private get fallbackDb(): InMemoryDatabase {
    return this.namespace === 'decoy' ? this.decoyFallbackDb : this.primaryFallbackDb;
  }

  getNamespace(): VaultNamespace {
    return this.namespace;
  }

  async setNamespace(ns: VaultNamespace): Promise<void> {
    const targetName = ns === 'decoy' ? 'tapaday_decoy.db' : 'tapaday.db';
    if (this.namespace === ns && this.dbName === targetName && this.db) {
      return;
    }
    if (this.db) {
      try {
        await this.db.closeAsync();
      } catch {
        // Ignore close errors
      }
      this.db = null;
    }
    this.namespace = ns;
    this.initPromise = null;
    await this.init(targetName);
  }

  private get isNativeRuntime(): boolean {
    return (
      (Platform.OS === 'ios' || Platform.OS === 'android') &&
      process.env.NODE_ENV !== 'test'
    );
  }

  async init(name = 'tapaday.db'): Promise<void> {
    if (this.db && this.dbName === name) {
      return;
    }
    if (this.initPromise && this.dbName === name) {
      return this.initPromise;
    }

    this.dbName = name;
    this.initPromise = (async () => {
      if (this.isNativeRuntime) {
        this.db = await SQLite.openDatabaseAsync(this.dbName);
        await this.db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      } else if (Platform.OS === 'ios' || Platform.OS === 'android') {
        try {
          this.db = await SQLite.openDatabaseAsync(this.dbName);
        } catch {
          this.db = null;
        }
      }
    })();

    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  private async ensureNativeDb(): Promise<SQLite.SQLiteDatabase | null> {
    if (!this.db && this.isNativeRuntime) {
      await this.init(this.dbName);
    }
    return this.db;
  }

  async execAsync(query: string): Promise<void> {
    const nativeDb = await this.ensureNativeDb();
    if (nativeDb) {
      try {
        await nativeDb.execAsync(query);
        return;
      } catch (err) {
        if (this.isNativeRuntime) {
          throw err;
        }
      }
    }
    await this.fallbackDb.execAsync(query);
  }

  async getAllAsync<T>(query: string, params: unknown[] = []): Promise<T[]> {
    const nativeDb = await this.ensureNativeDb();
    if (nativeDb) {
      try {
        return await nativeDb.getAllAsync<T>(query, ...(params as any[]));
      } catch (err) {
        if (this.isNativeRuntime) {
          throw err;
        }
      }
    }
    return await this.fallbackDb.getAllAsync<T>(query, params);
  }

  async getFirstAsync<T>(
    query: string,
    params: unknown[] = [],
  ): Promise<T | null> {
    const nativeDb = await this.ensureNativeDb();
    if (nativeDb) {
      try {
        return await nativeDb.getFirstAsync<T>(query, ...(params as any[]));
      } catch (err) {
        if (this.isNativeRuntime) {
          throw err;
        }
      }
    }
    return await this.fallbackDb.getFirstAsync<T>(query, params);
  }

  async runAsync(
    query: string,
    params: unknown[] = [],
  ): Promise<IRunResult> {
    const nativeDb = await this.ensureNativeDb();
    if (nativeDb) {
      try {
        const result = await nativeDb.runAsync(query, ...(params as any[]));
        return {
          lastInsertRowId: result.lastInsertRowId,
          changes: result.changes,
        };
      } catch (err) {
        if (this.isNativeRuntime) {
          throw err;
        }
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
    this.initPromise = null;
    this.fallbackDb.reset();
  }
}

export const localDb: ILocalDb = new ExpoLocalDb();
export * from './inMemoryDb';
