import { NativeModules, Platform } from 'react-native';

export type StorageLike = {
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

type BrowserStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Create a StorageLike backed by browser localStorage with per-call fallback if blocked. */
export function createWebLocalStorage(browserStorage?: BrowserStorage): StorageLike {
  const getTarget = (): BrowserStorage | null => {
    if (browserStorage) return browserStorage;
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      return window.localStorage;
    }
    return null;
  };

  return {
    async getItem(key) {
      const target = getTarget();
      if (!target) return memoryStorage.getItem(key);
      try {
        const val = target.getItem(key);
        return val !== null ? val : memoryStorage.getItem(key);
      } catch {
        return memoryStorage.getItem(key);
      }
    },
    async setItem(key, value) {
      const target = getTarget();
      if (!target) return memoryStorage.setItem(key, value);
      try {
        target.setItem(key, value);
      } catch {
        await memoryStorage.setItem(key, value);
      }
    },
    async removeItem(key) {
      const target = getTarget();
      await memoryStorage.removeItem(key);
      if (!target) return;
      try {
        target.removeItem(key);
      } catch {
        // Ignore blocked storage on remove
      }
    },
    async multiGet(keys) {
      const target = getTarget();
      if (!target) return memoryStorage.multiGet(keys);
      return Promise.all(
        keys.map(async (key): Promise<[string, string | null]> => {
          try {
            const val = target.getItem(key);
            return [key, val !== null ? val : await memoryStorage.getItem(key)];
          } catch {
            return [key, await memoryStorage.getItem(key)];
          }
        }),
      );
    },
    async multiSet(pairs) {
      const target = getTarget();
      if (!target) return memoryStorage.multiSet(pairs);
      for (const [key, value] of pairs) {
        try {
          target.setItem(key, value);
        } catch {
          await memoryStorage.setItem(key, value);
        }
      }
    },
    async multiRemove(keys) {
      const target = getTarget();
      await memoryStorage.multiRemove(keys);
      if (!target) return;
      for (const key of keys) {
        try {
          target.removeItem(key);
        } catch {
          // Ignore blocked storage on remove
        }
      }
    },
  };
}

function hasNativeAsyncStorage(): boolean {
  // JS package can load even when the native binary is missing.
  return NativeModules.RNCAsyncStorage != null;
}

function loadStorage(): StorageLike {
  if (Platform.OS === 'web' || (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined')) {
    return createWebLocalStorage();
  }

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

export const storage: StorageLike = loadStorage();
