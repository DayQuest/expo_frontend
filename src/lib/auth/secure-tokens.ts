import { NativeModules, Platform } from 'react-native';

// Hardware-backed tokens when SecureStore is present; else AsyncStorage fallback
type SecureStoreLike = {
  getItemAsync: (key: string, options?: object) => Promise<string | null>;
  setItemAsync: (key: string, value: string, options?: object) => Promise<void>;
  deleteItemAsync: (key: string, options?: object) => Promise<void>;
  WHEN_UNLOCKED_THIS_DEVICE_ONLY?: number;
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY?: number;
};

const SECURE_OPTS = (() => {
  try {
    const SecureStore = require('expo-secure-store') as SecureStoreLike;
    // iOS: readable only while device unlocked
    if (Platform.OS === 'ios' && SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY != null) {
      return { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
    }
  } catch {
    // SecureStore unavailable
  }
  return undefined;
})();

function loadSecureStore(): SecureStoreLike | null {
  if (Platform.OS === 'web') return null;
  try {
    const mod = require('expo-secure-store') as SecureStoreLike;
    if (mod && typeof mod.getItemAsync === 'function') return mod;
  } catch {
    // Package unresolved
  }
  if (__DEV__ && NativeModules.ExpoSecureStore == null) {
    console.warn(
      '[secure-tokens] expo-secure-store missing — AsyncStorage fallback. Rebuild Dev Client.',
    );
  }
  return null;
}

const secure = loadSecureStore();

export async function getSecureItem(key: string): Promise<string | null> {
  if (!secure) return null;
  try {
    return await secure.getItemAsync(key, SECURE_OPTS);
  } catch {
    return null;
  }
}

export async function setSecureItem(key: string, value: string): Promise<boolean> {
  if (!secure) return false;
  try {
    await secure.setItemAsync(key, value, SECURE_OPTS);
    return true;
  } catch {
    return false;
  }
}

export async function deleteSecureItem(key: string): Promise<void> {
  if (!secure) return;
  try {
    await secure.deleteItemAsync(key, SECURE_OPTS);
  } catch {
    // Best-effort clear
  }
}

export function isSecureTokenStoreAvailable(): boolean {
  return secure != null;
}
