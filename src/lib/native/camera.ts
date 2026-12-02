import { tryRequire } from '@/lib/native/optional-native';

export type CameraMod = typeof import('expo-camera');

let cached: CameraMod | null | undefined;

/** expo-camera, or null when the installed Dev Client was built without it. */
export function getCamera(): CameraMod | null {
  if (cached !== undefined) return cached;
  cached = tryRequire<CameraMod>(() => require('expo-camera'));
  if (!cached && __DEV__) {
    console.warn('[native] expo-camera unavailable — rebuild Dev Client.');
  }
  return cached;
}
