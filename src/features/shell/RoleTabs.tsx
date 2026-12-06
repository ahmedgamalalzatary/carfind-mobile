import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui';
import { useMyPermissions } from '@/features/auth/queries';
import type { Role } from '@/features/auth/types';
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
      screenOptions={{
        header: ({ options }) => <ShellHeader title={options.title ?? ''} />,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{ title: tab.title, href: tab.visible ? undefined : null, tabBarAccessibilityLabel: tab.title }}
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
 * The first app's floating bar: a rounded panel above the bottom edge, the chosen tab's icon on a soft
 * green pill. Hidden while the keyboard is open so it never covers a field.
 */
function FloatingTabBar({ state, emitter, navigateToTab, insets, tabs }: BottomTabBarProps & { tabs: TabSpec[] }) {
  const { colors, radius, spacing, shadows } = useTheme();
  const keyboardShown = useKeyboardShown();
  if (keyboardShown) return null;

  return (
    <View style={{ backgroundColor: colors.background, paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: insets.bottom + spacing.sm }}>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          minHeight: 66,
          borderRadius: radius.xl,
          borderWidth: 1.2,
          borderColor: colors.border,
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
                  paddingHorizontal: focused ? spacing.md + 2 : spacing.xs,
                  paddingVertical: 3,
                  borderRadius: radius.sm + 2,
                  backgroundColor: focused ? colors.primarySoft : 'transparent',
                }}
              >
                <MaterialCommunityIcons name={tab.icon} size={focused ? 24 : 22} color={focused ? colors.primary : colors.textSubtle} />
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
