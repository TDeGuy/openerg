import { Ionicons } from '@expo/vector-icons';
import { TopTabs } from 'expo-router/js-top-tabs';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ShellIcon } from '@/ui/ShellIcon';
import { font, useTheme } from '@/ui/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const icon =
  (on: IconName, off: IconName) =>
  ({ color, focused }: { color: unknown; focused: boolean }) => <Ionicons name={focused ? on : off} color={typeof color === 'string' ? color : undefined} size={24} />;

const shellIcon = ({ color }: { color: unknown }) => <ShellIcon color={typeof color === 'string' ? color : undefined} />;

/** Swipeable tabs (a pager that follows the finger), with the bar kept at the bottom. */
export default function TabsLayout() {
  const t = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <TopTabs
      tabBarPosition="bottom"
      screenOptions={{
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.textDim,
        tabBarStyle: { backgroundColor: t.surface, paddingBottom: bottom, elevation: 0, shadowOpacity: 0 },
        tabBarIndicatorStyle: { height: 0 },
        tabBarLabelStyle: { fontSize: 13, fontFamily: font.semibold, textTransform: 'none', margin: 0 },
        tabBarItemStyle: { paddingVertical: 8, paddingHorizontal: 0 },
        tabBarPressColor: 'transparent',
        sceneStyle: { backgroundColor: t.bg },
      }}>
      <TopTabs.Screen name="index" options={{ title: 'Row', tabBarIcon: shellIcon }} />
      <TopTabs.Screen name="history" options={{ title: 'Logbook', tabBarIcon: icon('book', 'book-outline') }} />
      <TopTabs.Screen name="trends" options={{ title: 'Trends', tabBarIcon: icon('trending-up', 'trending-up-outline') }} />
      <TopTabs.Screen name="tools" options={{ title: 'Tools', tabBarIcon: icon('stopwatch', 'stopwatch-outline') }} />
    </TopTabs>
  );
}
