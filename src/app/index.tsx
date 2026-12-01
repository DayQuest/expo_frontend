import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth/auth-context';

export default function GateScreen() {
  const { isReady, isLoggedIn, isGuest } = useAuth();
  const { palette } = useTheme();

  if (!isReady) {
    return (
      <View style={[styles.loading, { backgroundColor: palette.base }]}>
        <ActivityIndicator color={palette.header} />
      </View>
    );
  }

  if (isLoggedIn || isGuest) {
    return <Redirect href="/(tabs)" />;
  }

  return <Redirect href="/(auth)/welcome" />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
