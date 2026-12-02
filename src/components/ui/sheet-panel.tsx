import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/lib/i18n';

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** Secondary line under the title. */
  description?: string;
  children: React.ReactNode;
  /** Tapping the backdrop / pressing Escape closes the sheet (default true). */
  dismissible?: boolean;
  /** Center as a dialog instead of docking to the bottom (blocking prompts). */
  placement?: 'bottom' | 'center';
  testID?: string;
};

/**
 * The visual sheet: backdrop, handle, title, keyboard-safe scrolling body.
 * Platform wrappers (sheet.tsx / sheet.web.tsx) decide where it mounts.
 */
export function SheetPanel({
  onClose,
  title,
  description,
  children,
  dismissible = true,
  placement = 'bottom',
  testID,
}: Omit<SheetProps, 'visible'>) {
  const { palette } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const isBottom = placement === 'bottom';

  return (
    <View style={StyleSheet.absoluteFill} testID={testID}>
      <Animated.View entering={FadeIn.duration(160)} style={StyleSheet.absoluteFill}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          disabled={!dismissible}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: palette.backdrop }]}
        />
      </Animated.View>
      <KeyboardAvoidingView
        pointerEvents="box-none"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.container, isBottom ? styles.bottom : styles.center]}>
        <Animated.View
          entering={isBottom ? SlideInDown.duration(240) : FadeIn.duration(180)}
          accessibilityViewIsModal
          style={[
            styles.panel,
            isBottom ? styles.panelBottom : styles.panelCenter,
            {
              backgroundColor: palette.prim,
              borderColor: palette.border,
              paddingBottom: isBottom ? Spacing.four + insets.bottom : Spacing.four,
            },
          ]}>
          {isBottom ? <View style={[styles.handle, { backgroundColor: palette.borderStrong }]} /> : null}
          <ScrollView
            bounces={false}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}>
            {title ? (
              <View style={styles.header}>
                <AppText variant="mediumHeader" accessibilityRole="header">
                  {title}
                </AppText>
                {description ? (
                  <AppText variant="normalBody" tone="body">
                    {description}
                  </AppText>
                ) : null}
              </View>
            ) : null}
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  bottom: {
    justifyContent: 'flex-end',
  },
  center: {
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  panel: {
    maxHeight: '90%',
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  panelBottom: {
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    borderBottomWidth: 0,
  },
  panelCenter: {
    borderRadius: Radius.sheet,
    paddingTop: Spacing.four,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: Radius.pill,
    marginBottom: Spacing.three,
  },
  body: {
    gap: Spacing.three,
  },
  header: {
    gap: Spacing.one,
  },
});
