import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ScreenProps = {
  children: React.ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  /** When false, skip SafeAreaView (parent already handles insets). */
  safeArea?: boolean;
  /** Which insets to pad. Tab screens pass ['top']: the tab bar already covers the bottom. */
  edges?: Edge[];
};

export function Screen({
  children,
  scroll = false,
  style,
  contentStyle,
  refreshControl,
  safeArea = true,
  edges,
}: ScreenProps) {
  const { palette } = useTheme();

  const body = scroll ? (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, contentStyle]}
      showsVerticalScrollIndicator={false}
      refreshControl={refreshControl}>
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.content, contentStyle]}>{children}</View>
  );

  const framed = (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {body}
    </KeyboardAvoidingView>
  );

  if (!safeArea) {
    return <View style={[styles.safe, { backgroundColor: palette.base }, style]}>{framed}</View>;
  }

  return (
    <SafeAreaView edges={edges} style={[styles.safe, { backgroundColor: palette.base }, style]}>
      {framed}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
});
