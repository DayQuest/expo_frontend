import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/touchable';
import { Spacing } from '@/constants/theme';
import { useI18n } from '@/lib/i18n';

export type ScreenHeaderProps = {
  title?: string;
  subtitle?: string;
  /** Defaults to router.back(); pass null to hide the back button. */
  onBack?: (() => void) | null;
  /** Right-side action(s), e.g. an IconButton or refresh control. */
  right?: React.ReactNode;
};

/** Back button + one large title per screen. */
export function ScreenHeader({ title, subtitle, onBack, right }: ScreenHeaderProps) {
  const { t } = useI18n();
  const back =
    onBack === null
      ? null
      : (onBack ??
        (() => {
          if (router.canGoBack()) router.back();
          else router.replace('/');
        }));

  return (
    <View style={styles.wrap}>
      <View style={styles.bar}>
        {back ? (
          <IconButton
            icon="arrow-back"
            accessibilityLabel={t('common.back')}
            onPress={back}
            style={styles.back}
          />
        ) : (
          <View />
        )}
        <View style={styles.right}>{right}</View>
      </View>
      {title ? (
        <View style={styles.titles}>
          <AppText variant="bigHeader" accessibilityRole="header" numberOfLines={2}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="normalBody" tone="body">
              {subtitle}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.two,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  back: {
    marginLeft: -Spacing.two,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  titles: {
    gap: Spacing.one,
  },
});
