import { useSyncExternalStore } from 'react';
import { Appearance, type ColorSchemeName } from 'react-native';

/**
 * Web needs a server snapshot for static rendering; subscribe on the client.
 */
export function useColorScheme(): NonNullable<ColorSchemeName> {
  return useSyncExternalStore(
    (onStoreChange) => {
      const subscription = Appearance.addChangeListener(onStoreChange);
      return () => subscription.remove();
    },
    () => Appearance.getColorScheme() ?? 'light',
    () => 'light',
  );
}
