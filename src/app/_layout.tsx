import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';

import { INSTRUMENT_SANS_SOURCES } from '@/constants/fonts';
import { Palette } from '@/constants/theme';
import { AuthProvider } from '@/lib/auth/auth-context';

SplashScreen.preventAutoHideAsync();

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: Palette.base,
    card: Palette.prim,
    text: Palette.header,
    border: Palette.border,
    primary: Palette.header,
  },
};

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
    <AuthProvider>
      <ThemeProvider value={navigationTheme}>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Palette.base } }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="camera" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="camera-publish" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="user/[username]" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="reminders" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="follows" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="legal/[doc]" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="video/[uuid]" options={{ animation: 'slide_from_bottom', presentation: 'fullScreenModal' }} />
        </Stack>
      </ThemeProvider>
    </AuthProvider>
  );
}
