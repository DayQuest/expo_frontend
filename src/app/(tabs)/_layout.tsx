import { MaterialIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontFamily } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/lib/i18n';

/**
 * Bottom nav for Quest / Video / Profile.
 * Shared on native + web (old _layout.web.tsx hid the bar with height:100%).
 */
export default function TabsLayout() {
  const { palette } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.header,
        tabBarInactiveTintColor: palette.body,
        tabBarStyle: {
          backgroundColor: palette.prim,
          borderTopColor: palette.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          // A tab item needs ~52dp for icon + label (measured on web); the old
          // fixed 64/88 height with padding left the label ~5px and clipped it.
          height: 60 + insets.bottom,
          paddingTop: 0,
          paddingBottom: Math.max(insets.bottom, 8),
        },
        tabBarLabelStyle: {
          fontFamily: FontFamily.semiBold,
          fontSize: 11,
          lineHeight: 14,
          letterSpacing: -0.2,
        },
        sceneStyle: {
          backgroundColor: palette.base,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.quest'),
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="home" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="video"
        options={{
          title: t('tabs.video'),
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="play-arrow" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="person" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
