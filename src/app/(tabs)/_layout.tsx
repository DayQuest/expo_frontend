import { MaterialIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StyleSheet, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconSize, letterSpacing, Radius, Typography } from '@/constants/theme';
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
          ...Typography.tabLabel,
          letterSpacing: letterSpacing(Typography.tabLabel.fontSize),
        },
        sceneStyle: {
          backgroundColor: palette.base,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.quest'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="home" color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="video"
        options={{
          title: t('tabs.video'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              name={focused ? 'play-circle-filled' : 'play-circle-outline'}
              color={color}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? 'person' : 'person-outline'} color={color} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}

/** Tab icon with a subtle pill behind it when active (monochrome "selected" state). */
function TabIcon({
  name,
  color,
  focused,
}: {
  name: keyof typeof MaterialIcons.glyphMap;
  color: ColorValue;
  focused: boolean;
}) {
  const { palette } = useTheme();
  return (
    <View style={[tabStyles.pill, focused && { backgroundColor: palette.scnd }]}>
      <MaterialIcons name={name} color={color} size={IconSize.lg} />
    </View>
  );
}

const tabStyles = StyleSheet.create({
  pill: {
    width: 56,
    height: 30,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
