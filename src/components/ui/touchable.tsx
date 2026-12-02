import { MaterialIcons } from '@expo/vector-icons';
import {
  Platform,
  Pressable,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { HitSlop, IconSize, MinTouch, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic, type HapticKind } from '@/lib/haptics';

/** react-native-web adds `hovered` to the Pressable state; native never sets it. */
type PressState = PressableStateCallbackType & { hovered?: boolean };

export type TouchableFeedback = 'opacity' | 'highlight' | 'none';

export type TouchableProps = Omit<PressableProps, 'style'> & {
  /** opacity: dims on press (icons, links). highlight: tints the background (rows, cards). */
  feedback?: TouchableFeedback;
  haptic?: HapticKind | false;
  style?: StyleProp<ViewStyle> | ((state: PressState) => StyleProp<ViewStyle>);
};

/**
 * The one pressable surface for the app: consistent pressed + hover feedback,
 * pointer cursor on web, optional haptic, sensible default hitSlop.
 */
export function Touchable({
  feedback = 'opacity',
  haptic: hapticKind = false,
  style,
  onPress,
  disabled,
  hitSlop = HitSlop,
  accessibilityRole = 'button',
  ...rest
}: TouchableProps) {
  const { palette } = useTheme();

  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={
        onPress
          ? (e) => {
              if (hapticKind) haptic(hapticKind);
              onPress(e);
            }
          : undefined
      }
      style={(state: PressState) => {
        const active = state.pressed || state.hovered;
        const feedbackStyle: ViewStyle =
          feedback === 'opacity'
            ? { opacity: disabled ? 0.45 : state.pressed ? 0.6 : state.hovered ? 0.8 : 1 }
            : feedback === 'highlight'
              ? {
                  opacity: disabled ? 0.45 : 1,
                  ...(active ? { backgroundColor: palette.scnd } : null),
                }
              : {};
        const userStyle = typeof style === 'function' ? style(state) : style;
        return [
          Platform.OS === 'web' && !disabled ? webPointer : null,
          // Highlight: the caller's background shows when idle, and the scnd
          // (active) surface replaces it on press/hover.
          feedback === 'highlight' ? userStyle : null,
          feedbackStyle,
          feedback === 'highlight' ? null : userStyle,
        ];
      }}
      {...rest}
    />
  );
}

const webPointer: ViewStyle = { cursor: 'pointer' };

export type IconButtonProps = Omit<TouchableProps, 'children' | 'accessibilityLabel'> & {
  icon: keyof typeof MaterialIcons.glyphMap;
  /** Required: icon-only controls are invisible to screen readers without it. */
  accessibilityLabel: string;
  size?: number;
  color?: string;
  /** Draw a filled circle behind the icon. */
  filled?: boolean;
};

/** Icon-only button with a guaranteed 44pt touch target and an accessibility label. */
export function IconButton({
  icon,
  size = IconSize.lg,
  color,
  filled = false,
  style,
  ...rest
}: IconButtonProps) {
  const { palette } = useTheme();
  return (
    <Touchable
      feedback={filled ? 'opacity' : 'highlight'}
      style={(state) => [
        {
          minWidth: MinTouch,
          minHeight: MinTouch,
          borderRadius: Radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
        },
        filled ? { backgroundColor: palette.scnd } : null,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...rest}>
      <MaterialIcons name={icon} size={size} color={color ?? palette.header} />
    </Touchable>
  );
}
