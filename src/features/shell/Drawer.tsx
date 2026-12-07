// The side menu (contract 4): the role's items, opened from the header's menu button. It slides in
// from the right, the start side in Arabic.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Avatar, Badge, IconTile, useConfirm } from '@/components/ui';
import { Logo } from '@/features/auth/Brand';
import { logout } from '@/features/auth/logout';
import { ROLE_LABELS } from '@/features/auth/types';
import { ThemePill } from '@/features/settings/ThemePill';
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
  const { colors, radius, spacing, touchTarget } = useTheme();
  const confirm = useConfirm();
  const user = useSession((s) => s.session?.user);
  const [visible, setVisible] = useState(false);
  const close = useCallback(() => setVisible(false), []);
  const api = useMemo<DrawerApi>(() => ({ open: () => setVisible(true), close }), [close]);

  // Rows of one section together, in the order the sections first appear.
  const items = user ? drawerItemsFor(user.role).filter((item) => item.action !== 'logout') : [];
  const sections = [...new Set(items.map((item) => item.section))];
  const rows = sections.flatMap((section) => items.filter((item) => item.section === section));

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
            style={{
              width: '84%',
              maxWidth: 360,
              backgroundColor: colors.background,
              borderEndWidth: 1,
              borderEndColor: colors.border,
              borderTopEndRadius: radius.xl,
              borderBottomEndRadius: radius.xl,
              overflow: 'hidden',
            }}
          >
            <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Logo width={56} />
                <View style={{ flex: 1 }}>
                  <AppText variant="title" weight="heavy" style={{ letterSpacing: 2, writingDirection: 'ltr' }}>
                    CARFIND
                  </AppText>
                  <AppText variant="caption" color="textMuted">
                    منظومة الرصد والفرز الميداني
                  </AppText>
                </View>
              </View>

              {user ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    padding: spacing.md,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                  }}
                >
                  <Avatar active size={48} />
                  <View style={{ flex: 1, gap: spacing.xxs }}>
                    <AppText weight="bold" numberOfLines={1}>
                      {user.fullName}
                    </AppText>
                    {user.email ? (
                      <AppText variant="caption" color="textMuted" numberOfLines={1} style={{ writingDirection: 'ltr', textAlign: 'right' }}>
                        {user.email}
                      </AppText>
                    ) : null}
                    <Badge text={ROLE_LABELS[user.role]} tone="warning" icon="shield-account-outline" />
                  </View>
                </View>
              ) : null}

              <View style={{ gap: spacing.xxs }}>
                {rows.map((item, i) => (
                      <View key={item.key}>
                        {item.section && item.section !== rows[i - 1]?.section ? (
                          <AppText variant="caption" weight="bold" color="textSubtle" accessibilityRole="header" style={{ paddingTop: i ? spacing.md : 0, paddingBottom: spacing.xs }}>
                            {item.section}
                          </AppText>
                        ) : null}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={item.label}
                          onPress={() => choose(item)}
                          style={({ pressed }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.md,
                            minHeight: touchTarget + 8,
                            paddingHorizontal: spacing.sm,
                            borderRadius: radius.md,
                            backgroundColor: pressed ? colors.primarySoft : 'transparent',
                          })}
                        >
                          <IconTile name={item.icon} tone="neutral" size={38} />
                          <View style={{ flex: 1 }}>
                            <AppText weight="semibold">{item.label}</AppText>
                            {item.about ? (
                              <AppText variant="caption" color="textMuted" numberOfLines={1}>
                                {item.about}
                              </AppText>
                            ) : null}
                          </View>
                          <MaterialCommunityIcons name="chevron-left" size={20} color={colors.textSubtle} />
                        </Pressable>
                      </View>
                ))}
              </View>
            </ScrollView>

            {user
              ? drawerItemsFor(user.role)
                  .filter((item) => item.action === 'logout')
                  .map((item) => (
                    <View key={item.key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
                      <ThemePill />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={item.label}
                        onPress={() => choose(item)}
                        style={({ pressed }) => ({
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: spacing.sm,
                          minHeight: touchTarget,
                          borderRadius: radius.md,
                          borderWidth: 1.5,
                          borderColor: colors.danger,
                          backgroundColor: pressed ? colors.dangerSoft : 'transparent',
                        })}
                      >
                        <MaterialCommunityIcons name={item.icon} size={20} color={colors.danger} />
                        <AppText weight="bold" color="danger">
                          {item.label}
                        </AppText>
                      </Pressable>
                    </View>
                  ))
              : null}
          </SafeAreaView>
          <Pressable accessibilityRole="button" accessibilityLabel="إغلاق القائمة" style={{ flex: 1 }} onPress={close} />
        </View>
      </Modal>
    </DrawerContext.Provider>
  );
}
