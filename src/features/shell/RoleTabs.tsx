import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui';
import { useMyPermissions } from '@/features/auth/queries';
import { HOME_BY_ROLE, type Role } from '@/features/auth/types';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import { tabsFor, type TabSpec } from './navigation';
import { ShellHeader } from './ShellHeader';

/** The bottom tabs of a role (contract 4); a tab without its permission is hidden. */
export function RoleTabs({ role }: { role: Role }) {
  const { colors } = useTheme();
  const permissions = useMyPermissions();
  const tabs = tabsFor(role, permissions.data);

  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} tabs={tabs} />}
      screenOptions={{ sceneStyle: { backgroundColor: colors.background } }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            // null closes the route itself, so only for a missing permission: the bar leaves menu pages out by itself.
            href: tab.visible || tab.inMenu ? undefined : null,
            tabBarAccessibilityLabel: tab.title,
            header: () => <ShellHeader title={tab.heading} back={tab.inMenu} onBack={() => router.navigate(HOME_BY_ROLE[role])} />,
          }}
        />
      ))}
    </Tabs>
  );
}

function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setShown(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}

/**
 * The first app's floating bar: a rounded panel above the bottom edge, the chosen tab's filled icon on a
 * soft green pill. Hidden while the keyboard is open so it never covers a field, and on the pages the
 * side menu opens (those keep only the space of the phone's own bottom bar).
 */
function FloatingTabBar({ state, emitter, navigateToTab, insets, tabs }: BottomTabBarProps & { tabs: TabSpec[] }) {
  const { colors, radius, spacing, shadows, scheme } = useTheme();
  const keyboardShown = useKeyboardShown();
  if (keyboardShown) return null;
  if (tabs.find((t) => t.name === state.routes[state.index]?.name)?.inMenu) {
    return <View style={{ height: insets.bottom, backgroundColor: colors.background }} />;
  }

  return (
    <View style={{ backgroundColor: colors.background, paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: insets.bottom + spacing.sm }}>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          minHeight: 68,
          borderRadius: radius.xl,
          borderWidth: 1.2,
          borderColor: scheme === 'dark' ? `${colors.primary}38` : colors.border,
          backgroundColor: colors.surface,
          boxShadow: shadows.float,
          paddingHorizontal: spacing.xs,
        }}
      >
        {state.routes.map((route, index) => {
          const tab = tabs.find((t) => t.name === route.name);
          if (!tab?.visible) return null;
          const focused = index === state.index;
          const onPress = () => {
            tick.selection();
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.title}
              accessibilityState={{ selected: focused }}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, opacity: pressed ? 0.7 : 1 })}
            >
              <View
                style={{
                  paddingHorizontal: focused ? spacing.md : spacing.xs,
                  paddingVertical: focused ? 4 : 2,
                  borderRadius: radius.sm + 2,
                  backgroundColor: focused ? colors.primarySoft : 'transparent',
                }}
              >
                <MaterialCommunityIcons
                  name={focused ? tab.activeIcon : tab.icon}
                  size={focused ? 24 : 22}
                  color={focused ? colors.primary : colors.textSubtle}
                />
              </View>
              <AppText
                variant="caption"
                weight={focused ? 'bold' : 'semibold'}
                color={focused ? 'primary' : 'textSubtle'}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                style={{ lineHeight: 16 }}
              >
                {tab.title}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
