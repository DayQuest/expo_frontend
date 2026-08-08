import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';

export default function VerifyScreen() {
  const { refreshSession } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const canSubmit = code.length === 6 && /^\d{6}$/.test(code);

  const onVerify = async () => {
    setError(null);
    if (!canSubmit) {
      setError('Enter the 6-digit verification code');
      return;
    }

    setLoading(true);
    try {
      const ok = await AuthService.verify(Number(code));
      if (!ok) {
        setError('Invalid verification code');
        return;
      }

      // Better than Flutter (which bounced back to login): keep session → tabs
      await refreshSession();
      const loggedIn = await AuthService.isLoggedIn();
      if (loggedIn) {
        router.replace('/(tabs)');
      } else {
        router.replace('/(auth)/login');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <View style={styles.hero}>
        <AppText variant="bigHeader">Verify email</AppText>
        <AppText variant="normalBody" tone="body">
          Enter the 6-digit code we sent you.
        </AppText>
      </View>

      <View style={styles.sheet}>
        <TextField
          label="Verification code"
          keyboardType="number-pad"
          maxLength={6}
          value={code}
          onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
          editable={!loading}
          valid={canSubmit}
          onSubmitEditing={onVerify}
        />

        {error ? (
          <AppText variant="smallBody" style={styles.error}>
            {error}
          </AppText>
        ) : null}

        <Button
          label="Verify"
          loading={loading}
          disabled={!canSubmit}
          onPress={onVerify}
        />

        <Button
          label="Back to login"
          variant="outline"
          size="medium"
          onPress={() => router.replace('/(auth)/login')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: Spacing.four,
    paddingBottom: Spacing.five,
  },
  hero: {
    gap: Spacing.two,
    marginTop: Spacing.four,
  },
  sheet: {
    backgroundColor: Palette.prim,
    borderRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  error: {
    color: '#E57373',
  },
});
