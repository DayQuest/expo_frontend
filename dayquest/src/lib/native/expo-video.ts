import { tryRequire } from '@/lib/native/optional-native';

type ExpoVideoModule = typeof import('expo-video');

let cached: ExpoVideoModule | null | undefined;

export function getExpoVideo(): ExpoVideoModule | null {
  if (cached !== undefined) return cached;
  cached = tryRequire<ExpoVideoModule>(() => require('expo-video'));
  if (!cached && __DEV__) {
    console.warn('[native] expo-video unavailable — rebuild Dev Client.');
  }
  return cached;
}

export function hasExpoVideo() {
  return getExpoVideo() != null;
}
