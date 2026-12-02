import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export type HapticKind = 'light' | 'medium' | 'selection' | 'success' | 'warning' | 'error';

/**
 * Fire-and-forget haptic feedback. No-op on web and swallows failures
 * (devices without a taptic engine, simulators).
 */
export function haptic(kind: HapticKind = 'light'): void {
  if (Platform.OS === 'web') return;
  let result: Promise<void>;
  switch (kind) {
    case 'selection':
      result = Haptics.selectionAsync();
      break;
    case 'medium':
      result = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      break;
    case 'success':
      result = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      break;
    case 'warning':
      result = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      break;
    case 'error':
      result = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      break;
    default:
      result = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }
  result.catch(() => {});
}
