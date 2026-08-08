import { tryRequire } from '@/lib/native/optional-native';

export type ImagePickerMod = typeof import('expo-image-picker');

let cached: ImagePickerMod | null | undefined;

export function getImagePicker(): ImagePickerMod | null {
  if (cached !== undefined) return cached;
  cached = tryRequire<ImagePickerMod>(() => require('expo-image-picker'));
  if (!cached && __DEV__) {
    console.warn('[native] expo-image-picker unavailable — rebuild Dev Client.');
  }
  return cached;
}
