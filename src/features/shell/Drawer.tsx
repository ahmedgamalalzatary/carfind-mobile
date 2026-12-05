// The side menu (contract 4): the role's items, opened from the header's menu button. It slides in
// from the right, the start side in Arabic.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, useConfirm } from '@/components/ui';
import { logout } from '@/features/auth/logout';
import { ROLE_LABELS } from '@/features/auth/types';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { drawerItemsFor, type DrawerItem } from './navigation';

type DrawerApi = { open: () => void; close: () => void };

const DrawerContext = createContext<DrawerApi | null>(null);

export function useDrawer(): DrawerApi {
  const api = useContext(DrawerContext);
  if (!api) throw new Error('useDrawer must be used inside DrawerProvider');
  return api;
}

export function DrawerProvider({ children }: { children: ReactNode }) {
  const { colors, spacing, touchTarget } = useTheme();
  const confirm = useConfirm();
  const user = useSession((s) => s.session?.user);
  const [visible, setVisible] = useState(false);
  const close = useCallback(() => setVisible(false), []);
  const api = useMemo<DrawerApi>(() => ({ open: () => setVisible(true), close }), [close]);

  const choose = (item: DrawerItem) => {
    close();
    if (item.action === 'logout') {
      void confirm({
        title: 'تسجيل الخروج؟',
        message: 'ستحتاج إلى البريد الإلكتروني وكلمة المرور للدخول مرة أخرى.',
        confirmLabel: 'خروج',
      }).then((yes) => {
        if (yes) void logout();
      });
    } else if (item.href) {
      router.push(item.href as never);
    }
  };

  return (
    <DrawerContext.Provider value={api}>
      {children}
      <Modal visible={visible} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
        <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.backdrop }}>
          <SafeAreaView
            edges={['top', 'bottom']}
            accessibilityViewIsModal
            style={{ width: '82%', maxWidth: 360, backgroundColor: colors.surfaceRaised }}
          >
            <ScrollView contentContainerStyle={{ paddingVertical: spacing.lg }}>
              <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.xxs }}>
                <AppText variant="title" weight="bold">
                  {user?.fullName ?? ''}
                </AppText>
                <AppText color="textMuted">{user ? ROLE_LABELS[user.role] : ''}</AppText>
              </View>
              {user
                ? drawerItemsFor(user.role).map((item) => (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityLabel={item.label}
                      onPress={() => choose(item)}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.md,
                        minHeight: touchTarget,
                        paddingHorizontal: spacing.lg,
                        backgroundColor: pressed ? colors.primarySoft : 'transparent',
                      })}
                    >
                      <MaterialCommunityIcons
                        name={item.icon}
                        size={22}
                        color={item.action === 'logout' ? colors.danger : colors.textMuted}
                      />
                      <AppText color={item.action === 'logout' ? 'danger' : 'text'}>{item.label}</AppText>
                    </Pressable>
                  ))
                : null}
            </ScrollView>
          </SafeAreaView>
          <Pressable accessibilityRole="button" accessibilityLabel="إغلاق القائمة" style={{ flex: 1 }} onPress={close} />
        </View>
      </Modal>
    </DrawerContext.Provider>
  );
}
