import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { AuthService } from '@/lib/auth/auth-service';

export default function RegisterScreen() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [betaKey, setBetaKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onRegister = async () => {
    setError(null);
    if (!username.trim() || !email.trim() || !password || !betaKey.trim()) {
      setError('Please fill in all fields');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);
    try {
      const registered = await AuthService.register(
        username.trim(),
        email.trim(),
        password,
        betaKey.trim(),
      );

      if (registered === null) {
        setError('Invalid beta key');
        return;
      }
      if (!registered) {
        setError('Username or email is already taken');
        return;
      }

      // Flutter: register → login → email verification
      const loggedIn = await AuthService.login(username.trim(), password);
      if (loggedIn === null) {
        setError('Registered, but network error on login. Try logging in.');
        return;
      }
      if (!loggedIn) {
        setError('Registered, but automatic login failed. Try logging in.');
        return;
      }

      router.replace('/(auth)/verify');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <View style={styles.hero}>
        <AppText variant="bigHeader">Register</AppText>
        <AppText variant="normalBody" tone="body">
          Join DayQuest with your beta key.
        </AppText>
      </View>

      <View style={styles.sheet}>
        <TextField
          label="Username"
          autoCapitalize="none"
          autoCorrect={false}
          value={username}
          onChangeText={setUsername}
          editable={!loading}
        />
        <TextField
          label="Email"
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
          editable={!loading}
          valid={email.includes('@')}
        />
        <TextField
          label="Password"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          editable={!loading}
          valid={password.length >= 8}
        />
        <TextField
          label="Confirm password"
          secureTextEntry
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          editable={!loading}
          valid={confirmPassword.length >= 8 && confirmPassword === password}
        />
        <TextField
          label="Beta key"
          autoCapitalize="none"
          value={betaKey}
          onChangeText={setBetaKey}
          editable={!loading}
        />

        {error ? (
          <AppText variant="smallBody" style={styles.error}>
            {error}
          </AppText>
        ) : null}

        <Button label="Register" loading={loading} onPress={onRegister} />

        <View style={styles.footer}>
          <AppText variant="smallBody" tone="body">
            Already have an account?
          </AppText>
          <Link href="/(auth)/login" asChild>
            <Pressable>
              <AppText variant="smallBody">Log in</AppText>
            </Pressable>
          </Link>
        </View>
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
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
