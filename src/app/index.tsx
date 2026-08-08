import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Palette } from '@/constants/theme';
import { useAuth } from '@/lib/auth/auth-context';

export default function GateScreen() {
  const { isReady, isLoggedIn } = useAuth();

  if (!isReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={Palette.header} />
      </View>
    );
  }

  if (isLoggedIn) {
    return <Redirect href="/(tabs)" />;
  }

  return <Redirect href="/(auth)/welcome" />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: Palette.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
