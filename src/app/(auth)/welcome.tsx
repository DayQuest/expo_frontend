import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Palette, Radius, Spacing } from '@/constants/theme';

/**
 * Auth entry matching the style-cheat mockup:
 * "Welcome!" + sheet with Register (primary) / Log in (outline).
 */
export default function WelcomeScreen() {
  return (
    <Screen contentStyle={styles.screen}>
      <View style={styles.hero}>
        <AppText variant="bigHeader">Welcome!</AppText>
      </View>

      <View style={styles.sheet}>
        <AppText variant="normalBody" tone="body" style={styles.subtitle}>
          Create an account or sign in to continue your daily quest.
        </AppText>

        <Button
          label="Register"
          variant="primary"
          onPress={() => router.push('/(auth)/register')}
        />

        <AppText variant="smallBody" tone="body" style={styles.or}>
          or
        </AppText>

        <Button
          label="Log in"
          variant="outline"
          onPress={() => router.push('/(auth)/login')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    justifyContent: 'space-between',
    paddingBottom: Spacing.five,
  },
  hero: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingBottom: Spacing.five,
  },
  sheet: {
    backgroundColor: Palette.prim,
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    borderBottomLeftRadius: Radius.sheet,
    borderBottomRightRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  subtitle: {
    marginBottom: Spacing.two,
  },
  or: {
    textAlign: 'center',
  },
});
