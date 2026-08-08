import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/auth-context';
import { AuthService } from '@/lib/auth/auth-service';

export default function LoginScreen() {
  const { refreshSession } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formInfo, setFormInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [showForgot, setShowForgot] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const onLogin = async () => {
    let hasError = false;
    setUsernameError(null);
    setPasswordError(null);
    setFormError(null);
    setFormInfo(null);

    if (!username.trim()) {
      setUsernameError('Username is required');
      hasError = true;
    }
    if (!password) {
      setPasswordError('Password is required');
      hasError = true;
    }
    if (hasError) return;

    setLoading(true);
    try {
      const result = await AuthService.login(username.trim(), password);
      if (result === null) {
        setFormError('Network error. Please try again.');
        return;
      }
      if (!result) {
        setFormError('Login failed. Check username and password.');
        return;
      }
      await refreshSession();
      router.replace('/(tabs)');
    } finally {
      setLoading(false);
    }
  };

  const onForgotPassword = async () => {
    setFormError(null);
    setFormInfo(null);
    if (!resetEmail.trim()) {
      setFormError('Enter your email address');
      return;
    }
    setResetLoading(true);
    try {
      const email = resetEmail.trim();
      const ok = await AuthService.forgotPassword(email);
      if (ok) {
        setShowForgot(false);
        router.push({
          pathname: '/(auth)/reset-password',
          params: { email },
        });
      } else {
        setFormError('Could not send reset email.');
      }
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <Screen scroll contentStyle={styles.screen}>
      <View style={styles.hero}>
        <AppText variant="bigHeader">Log in</AppText>
        <AppText variant="normalBody" tone="body" style={styles.subtitle}>
          Welcome back to DayQuest.
        </AppText>
      </View>

      <View style={styles.sheet}>
        <TextField
          label="Username"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          value={username}
          onChangeText={setUsername}
          error={usernameError}
          editable={!loading}
        />
        <TextField
          label="Password"
          secureTextEntry
          autoComplete="password"
          textContentType="password"
          value={password}
          onChangeText={setPassword}
          error={passwordError}
          editable={!loading}
          onSubmitEditing={onLogin}
          valid={password.length >= 8}
        />

        <Pressable
          onPress={() => {
            setShowForgot((v) => !v);
            setFormError(null);
          }}
          style={styles.forgot}>
          <AppText variant="smallBody" tone="body">
            Forgot password?
          </AppText>
        </Pressable>

        {showForgot ? (
          <View style={styles.resetBlock}>
            <TextField
              label="Email"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              value={resetEmail}
              onChangeText={setResetEmail}
              editable={!resetLoading}
            />
            <Button
              label="Send reset link"
              size="medium"
              variant="outline"
              loading={resetLoading}
              onPress={onForgotPassword}
            />
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/(auth)/reset-password',
                  params: resetEmail.trim() ? { email: resetEmail.trim() } : {},
                })
              }>
              <AppText variant="smallBody" tone="body">
                Already have a reset token?
              </AppText>
            </Pressable>
          </View>
        ) : null}

        {formError ? (
          <AppText variant="smallBody" style={styles.error}>
            {formError}
          </AppText>
        ) : null}
        {formInfo ? (
          <AppText variant="smallBody" style={styles.info}>
            {formInfo}
          </AppText>
        ) : null}

        <Button label="Log in" loading={loading} onPress={onLogin} />

        <View style={styles.footer}>
          <AppText variant="smallBody" tone="body">
            No account?
          </AppText>
          <Link href="/(auth)/register" asChild>
            <Pressable>
              <AppText variant="smallBody">Register</AppText>
            </Pressable>
          </Link>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    justifyContent: 'flex-end',
    gap: Spacing.four,
    paddingBottom: Spacing.five,
  },
  hero: {
    gap: Spacing.two,
    marginTop: Spacing.six,
  },
  subtitle: {
    maxWidth: 280,
  },
  sheet: {
    backgroundColor: Palette.prim,
    borderRadius: Radius.sheet,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  forgot: {
    alignSelf: 'flex-end',
  },
  resetBlock: {
    gap: Spacing.two,
  },
  error: {
    color: '#E57373',
  },
  info: {
    color: '#81C784',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
});
