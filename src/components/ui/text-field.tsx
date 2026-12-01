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
import {
  FontFamily,
  letterSpacing,
  Radius,
  Spacing,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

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
  ...rest
}: TextFieldProps) {
  const { palette } = useTheme();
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
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[
            styles.input,
            { color: palette.header },
            valid && styles.inputWithIcon,
            style,
          ]}
          {...rest}
        />
        {secureTextEntry ? (
          <MaterialIcons
            name={hidden ? 'visibility-off' : 'visibility'}
            size={20}
            color={palette.body}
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
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
  },
  input: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: 14,
    lineHeight: 18,
    letterSpacing: letterSpacing(14),
    paddingVertical: Spacing.three,
  },
  inputWithIcon: {
    marginLeft: Spacing.two,
  },
  leadingIcon: {
    marginRight: Spacing.one,
  },
  trailingIcon: {
    marginLeft: Spacing.two,
  },
  error: {
    marginLeft: Spacing.one,
  },
});
