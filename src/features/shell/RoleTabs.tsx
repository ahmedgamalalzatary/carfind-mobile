import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

import { useMyPermissions } from '@/features/auth/queries';
import type { Role } from '@/features/auth/types';
import { useTheme } from '@/theme';

import { tabsFor } from './navigation';
import { ShellHeader } from './ShellHeader';

/** The bottom tabs of a role (contract 4); a tab without its permission is hidden. */
export function RoleTabs({ role }: { role: Role }) {
  const { colors, fontFamily } = useTheme();
  const permissions = useMyPermissions();
  const tabs = tabsFor(role, permissions.data);

  return (
    <Tabs
      screenOptions={{
        header: ({ options }) => <ShellHeader title={options.title ?? ''} />,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            href: tab.visible ? undefined : null,
            tabBarAccessibilityLabel: tab.title,
            tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name={tab.icon} color={String(color)} size={size} />,
          }}
        />
      ))}
    </Tabs>
  );
}
