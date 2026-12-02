import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';

import { AuthPromptModal } from '@/components/auth/auth-prompt-modal';
import { TermsAcceptanceModal } from '@/components/auth/terms-acceptance-modal';
import { ToastProvider } from '@/components/ui/toast';
import { WebDesktopFrame } from '@/components/ui/web-desktop-frame';
import { INSTRUMENT_SANS_SOURCES } from '@/constants/fonts';
import { AppThemeProvider, useTheme } from '@/hooks/use-theme';
import { AuthProvider } from '@/lib/auth/auth-context';
import { I18nProvider } from '@/lib/i18n';

SplashScreen.preventAutoHideAsync();

function RootShell() {
  const { palette } = useTheme();

  const navigationTheme = useMemo(() => {
    const base = palette.isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: palette.base,
        card: palette.prim,
        text: palette.header,
        border: palette.border,
        primary: palette.header,
      },
    };
  }, [palette]);

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={palette.statusBar} />
      <WebDesktopFrame>
        <ToastProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.base } }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="camera" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
            <Stack.Screen
              name="record"
              options={{
                presentation: 'fullScreenModal',
                animation: 'fade',
                contentStyle: { backgroundColor: '#000' },
                gestureEnabled: false,
              }}
            />
            <Stack.Screen
              name="edit"
              options={{
                presentation: 'fullScreenModal',
                animation: 'fade',
                contentStyle: { backgroundColor: '#000' },
                gestureEnabled: false,
              }}
            />
            <Stack.Screen name="camera-publish" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="user/[username]" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="reminders" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="follows" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="blocked-users" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="account-deletion" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="edit-profile" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="streak" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="legal/[doc]" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="group/create" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="group/[id]" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="group/pool/[id]" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="video/[uuid]" options={{ animation: 'slide_from_bottom', presentation: 'fullScreenModal' }} />
          </Stack>
          <AuthPromptModal />
          <TermsAcceptanceModal />
        </ToastProvider>
      </WebDesktopFrame>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(INSTRUMENT_SANS_SOURCES);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <I18nProvider>
      <AppThemeProvider>
        <AuthProvider>
          <RootShell />
        </AuthProvider>
      </AppThemeProvider>
    </I18nProvider>
  );
}
