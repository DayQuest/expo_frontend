import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileView } from '@/components/profile/profile-view';
import { useTheme } from '@/hooks/use-theme';

export default function ProfileScreen() {
  const { palette } = useTheme();

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: palette.base }]} edges={['top']}>
      <View style={styles.fill}>
        <ProfileView />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  fill: {
    flex: 1,
  },
});
