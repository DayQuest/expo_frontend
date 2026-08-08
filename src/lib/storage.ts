
import { NativeModules } from 'react-native';

type StorageLike = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
  multiGet: (keys: string[]) => Promise<[string, string | null][]>;
  multiSet: (keyValuePairs: [string, string][]) => Promise<void>;
  multiRemove: (keys: string[]) => Promise<void>;
};

const memory = new Map<string, string>();

const memoryStorage: StorageLike = {
  async getItem(key) {
    return memory.has(key) ? memory.get(key)! : null;
  },
  async setItem(key, value) {
    memory.set(key, value);
  },
  async removeItem(key) {
    memory.delete(key);
  },
  async multiGet(keys) {
    return keys.map((key) => [key, memory.has(key) ? memory.get(key)! : null]);
  },
  async multiSet(pairs) {
    for (const [key, value] of pairs) memory.set(key, value);
  },
  async multiRemove(keys) {
    for (const key of keys) memory.delete(key);
  },
};

function hasNativeAsyncStorage(): boolean {
  // JS package can load even when the native binary is missing.
  return NativeModules.RNCAsyncStorage != null;
}

function loadNativeStorage(): StorageLike {
  if (!hasNativeAsyncStorage()) {
    if (__DEV__) {
      console.warn(
        '[storage] AsyncStorage native module missing — in-memory fallback. Rebuild iOS Dev Client.',
      );
    }
    return memoryStorage;
  }

  try {
    const mod = require('@react-native-async-storage/async-storage');
    const candidate = mod?.default ?? mod;
    if (candidate && typeof candidate.getItem === 'function') {
      return candidate as StorageLike;
    }
  } catch {
    // Package unresolved or threw on load
  }

  if (__DEV__) {
    console.warn(
      '[storage] AsyncStorage unavailable — in-memory fallback. Rebuild iOS Dev Client.',
    );
  }
  return memoryStorage;
}

export const storage: StorageLike = loadNativeStorage();
