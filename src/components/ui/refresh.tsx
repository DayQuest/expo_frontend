import { Platform, RefreshControl } from 'react-native';

import { IconButton } from '@/components/ui/touchable';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/lib/i18n';

/**
 * Pull-to-refresh on native. Returns undefined on web, where RefreshControl is
 * a no-op; pair it with <WebRefreshButton> in the screen header.
 */
export function useRefreshControl(refreshing: boolean, onRefresh: () => void) {
  const { palette } = useTheme();
  if (Platform.OS === 'web') return undefined;
  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={palette.header}
      colors={[palette.header]}
      progressBackgroundColor={palette.prim}
    />
  );
}

/** Header refresh button, rendered only on web (native users pull to refresh). */
export function WebRefreshButton({
  onRefresh,
  refreshing = false,
}: {
  onRefresh: () => void;
  refreshing?: boolean;
}) {
  const { t } = useI18n();
  if (Platform.OS !== 'web') return null;
  return (
    <IconButton
      icon="refresh"
      accessibilityLabel={t('common.refresh')}
      disabled={refreshing}
      onPress={onRefresh}
    />
  );
}
