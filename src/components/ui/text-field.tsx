import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { IconButton } from '@/components/ui/touchable';
import { IconSize, letterSpacing, Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/lib/i18n';

export type TextFieldProps = TextInputProps & {
  label?: string;
  error?: string | null;
  valid?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
};

export function TextField({
  label,
  error,
  valid = false,
  containerStyle,
  style,
  secureTextEntry,
  onFocus,
  onBlur,
  ...rest
}: TextFieldProps) {
  const { palette } = useTheme();
  const { t } = useI18n();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(Boolean(secureTextEntry));

  const borderColor = error
    ? palette.danger
    : focused
      ? palette.borderStrong
      : palette.border;

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? (
        <AppText variant="smallBody" tone="body" style={styles.label}>
          {label}
        </AppText>
      ) : null}
      <View
        style={[
          styles.field,
          { borderColor, backgroundColor: palette.scnd },
        ]}>
        {valid ? (
          <MaterialIcons
            name="check-circle"
            size={20}
            color={palette.successText}
            style={styles.leadingIcon}
          />
        ) : null}
        <TextInput
          placeholderTextColor={palette.body}
          secureTextEntry={secureTextEntry ? hidden : false}
          accessibilityLabel={rest.accessibilityLabel ?? label}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            { color: palette.header },
            valid && styles.inputWithIcon,
            style,
          ]}
        />
        {secureTextEntry ? (
          <IconButton
            icon={hidden ? 'visibility-off' : 'visibility'}
            size={IconSize.md}
            color={palette.body}
            accessibilityLabel={hidden ? t('common.showPassword') : t('common.hidePassword')}
            onPress={() => setHidden((v) => !v)}
            style={styles.trailingIcon}
          />
        ) : null}
      </View>
      {error ? (
        <AppText variant="smallBody" tone="danger" style={styles.error}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.one,
    alignSelf: 'stretch',
  },
  label: {
    marginLeft: Spacing.one,
  },
  field: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: Radius.field,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
  },
  input: {
    flex: 1,
    ...Typography.normalBody,
    letterSpacing: letterSpacing(Typography.normalBody.fontSize),
    paddingVertical: Spacing.three,
  },
  inputWithIcon: {
    marginLeft: Spacing.two,
  },
  leadingIcon: {
    marginRight: Spacing.one,
  },
  trailingIcon: {
    // The 44pt touch target is larger than the icon; pull it to the field edge.
    marginRight: -Spacing.two,
  },
  error: {
    marginLeft: Spacing.one,
  },
});
