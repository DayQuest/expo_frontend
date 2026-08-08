import { MaterialIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { Platform, StyleSheet } from 'react-native';

import { FontFamily, Palette } from '@/constants/theme';

/**
 * Bottom nav for Quest / Video / Profile.
 * Shared on native + web (old _layout.web.tsx hid the bar with height:100%).
 */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Palette.header,
        tabBarInactiveTintColor: Palette.body,
        tabBarStyle: {
          backgroundColor: Palette.prim,
          borderTopColor: Palette.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: Platform.select({ ios: 88, default: 64 }),
          paddingTop: 6,
          paddingBottom: Platform.select({ ios: 28, default: 10 }),
        },
        tabBarLabelStyle: {
          fontFamily: FontFamily.medium,
          fontSize: 11,
          letterSpacing: -0.2,
        },
        sceneStyle: {
          backgroundColor: Palette.base,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Quest',
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="home" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="video"
        options={{
          title: 'Video',
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="play-arrow" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="person" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
