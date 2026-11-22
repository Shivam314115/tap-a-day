import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export interface ISecureStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

class HybridSecureStore implements ISecureStore {
  private inMemoryFallback = new Map<string, string>();

  private get isNative(): boolean {
    return Platform.OS === 'ios' || Platform.OS === 'android';
  }

  async getItem(key: string): Promise<string | null> {
    if (this.isNative) {
      try {
        const available = await SecureStore.isAvailableAsync();
        if (available) {
          return await SecureStore.getItemAsync(key);
        }
      } catch {
        // Fallback to in-memory on error
      }
    }
    return this.inMemoryFallback.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    if (this.isNative) {
      try {
        const available = await SecureStore.isAvailableAsync();
        if (available) {
          await SecureStore.setItemAsync(key, value);
          return;
        }
      } catch {
        // Fallback to in-memory on error
      }
    }
    this.inMemoryFallback.set(key, value);
  }

  async deleteItem(key: string): Promise<void> {
    if (this.isNative) {
      try {
        const available = await SecureStore.isAvailableAsync();
        if (available) {
          await SecureStore.deleteItemAsync(key);
          return;
        }
      } catch {
        // Fallback to in-memory on error
      }
    }
    this.inMemoryFallback.delete(key);
  }
}

export const secureStore: ISecureStore = new HybridSecureStore();
