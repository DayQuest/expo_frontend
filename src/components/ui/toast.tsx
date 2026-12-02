import { MaterialIcons } from '@expo/vector-icons';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Touchable } from '@/components/ui/touchable';
import { IconSize, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { useI18n } from '@/lib/i18n';

export type ToastTone = 'info' | 'success' | 'error';

export type ToastItem = { id: number; message: string; tone: ToastTone };

export const TOAST_DURATION_MS = 3000;

/**
 * Holds the current toast and dismisses it after `durationMs`.
 * A new toast replaces the current one and restarts the timer.
 */
export class ToastController {
  private current: ToastItem | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private nextId = 1;
  private listeners = new Set<() => void>();

  constructor(private readonly durationMs = TOAST_DURATION_MS) {}

  getSnapshot = (): ToastItem | null => this.current;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  show = (message: string, tone: ToastTone = 'info'): void => {
    this.clearTimer();
    this.current = { id: this.nextId++, message, tone };
    this.emit();
    this.timer = setTimeout(this.dismiss, this.durationMs);
  };

  dismiss = (): void => {
    this.clearTimer();
    if (this.current === null) return;
    this.current = null;
    this.emit();
  };

  destroy(): void {
    this.clearTimer();
    this.listeners.clear();
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private emit() {
    this.listeners.forEach((l) => l());
  }
}

type ToastContextValue = {
  show: (message: string, tone?: ToastTone) => void;
  success: (message: string) => void;
  /** Defaults to the generic "Something went wrong" message. */
  error: (message?: string) => void;
  /** @internal used by ToastOutlet */
  controller?: ToastController;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const ICONS: Record<ToastTone, keyof typeof MaterialIcons.glyphMap> = {
  info: 'info-outline',
  success: 'check-circle',
  error: 'error-outline',
};

/** One app-wide toast, auto-dismissed after TOAST_DURATION_MS (tap to dismiss early). */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [controller] = useState(() => new ToastController());
  const { t } = useI18n();

  useEffect(() => () => controller.destroy(), [controller]);

  const value = useMemo<ToastContextValue>(() => {
    const show = (message: string, tone: ToastTone = 'info') => {
      if (tone === 'error') haptic('error');
      else if (tone === 'success') haptic('success');
      controller.show(message, tone);
    };
    return {
      show,
      success: (message) => show(message, 'success'),
      error: (message) => show(message ?? t('common.actionFailed'), 'error'),
      controller,
    };
  }, [controller, t]);

  return (
    <ToastContext.Provider value={value}>
      <View style={styles.host}>
        {children}
        <ToastView controller={controller} />
      </View>
    </ToastContext.Provider>
  );
}

function ToastView({ controller }: { controller: ToastController }) {
  const toast = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const { palette } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  if (!toast) return null;

  const iconColor =
    toast.tone === 'error'
      ? palette.dangerText
      : toast.tone === 'success'
        ? palette.successText
        : palette.header;

  return (
    <View pointerEvents="box-none" style={[styles.layer, { top: insets.top + Spacing.two }]}>
      <Animated.View key={toast.id} entering={FadeInUp.duration(180)} exiting={FadeOutUp.duration(160)}>
        <Touchable
          onPress={controller.dismiss}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          accessibilityHint={t('common.dismiss')}
          style={[styles.toast, { backgroundColor: palette.scnd, borderColor: palette.borderStrong }]}>
          <MaterialIcons name={ICONS[toast.tone]} size={IconSize.md} color={iconColor} />
          <AppText variant="normalBody" style={styles.text}>
            {toast.message}
          </AppText>
        </Touchable>
      </Animated.View>
    </View>
  );
}

/**
 * Renders the current toast at this point in the tree. Native <Modal>s draw above
 * the whole app, so sheets mount an outlet inside themselves to keep toasts visible.
 */
export function ToastOutlet() {
  const ctx = useContext(ToastContext);
  if (!ctx?.controller) return null;
  return <ToastView controller={ctx.controller} />;
}

/** Show transient feedback. Outside the provider (e.g. tests) it is a no-op. */
export function useToast(): ToastContextValue {
  return useContext(ToastContext) ?? NOOP;
}

const NOOP: ToastContextValue = { show: () => {}, success: () => {}, error: () => {} };

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
  layer: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    alignItems: 'center',
    zIndex: 2000,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    maxWidth: 420,
    paddingVertical: Spacing.two + Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: {
    flexShrink: 1,
  },
});
