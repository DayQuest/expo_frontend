import { MaterialIcons } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import { useRef } from 'react';
import { StyleSheet, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToast } from '@/components/ui/toast';
import { IconSize, letterSpacing, Radius, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { QuestService } from '@/lib/api/quest-service';
import { useAuth } from '@/lib/auth/auth-context';
import { haptic } from '@/lib/haptics';
import { useI18n } from '@/lib/i18n';

/**
 * Bottom nav for Quest / Create / Video / Profile.
 * Shared on native + web (old _layout.web.tsx hid the bar with height:100%).
 */
export default function TabsLayout() {
  const { palette } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { requireAuth } = useAuth();
  const toast = useToast();
  const opening = useRef(false);

  /** "+" never shows a screen: it opens the camera for today's quest. */
  const openCreate = async () => {
    if (opening.current) return;
    if (!requireAuth(t('guest.reasonStartQuest'))) return;
    opening.current = true;
    haptic('light');
    try {
      const quest = await QuestService.fetchQuest();
      const questUuid = (quest?.uuid ?? '').trim();
      if (!quest || !questUuid || questUuid === 'NONE') {
        toast.error(t('quest.missingIdToast'));
        return;
      }
      router.push({
        pathname: '/camera',
        params: {
          questUuid,
          questTitle: quest.title ?? '',
          questDescription: quest.description ?? '',
        },
      });
    } finally {
      opening.current = false;
    }
  };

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
      {/* Five tabs so "+" sits dead center. */}
      <Tabs.Screen
        name="create"
        options={{
          title: t('tabs.create'),
          tabBarAccessibilityLabel: t('tabs.createA11y'),
          tabBarIcon: () => <CreateIcon />,
        }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            void openCreate();
          },
        }}
      />
      <Tabs.Screen
        name="friends"
        options={{
          title: t('tabs.friends'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? 'people' : 'people-outline'} color={color} focused={focused} />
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

/** The create button: filled like the primary button, so it stands out but stays monochrome. */
function CreateIcon() {
  const { palette } = useTheme();
  return (
    <View style={[tabStyles.pill, { backgroundColor: palette.primaryButton }]}>
      <MaterialIcons name="add" color={palette.primaryButtonText} size={IconSize.lg} />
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
