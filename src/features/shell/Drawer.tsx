// The side menu (contract 4), as in the first app: the app's mark, the user's card (opens the profile),
// the role's pages, then the theme switch and sign out. It slides in from the start side, the right.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Animated, Easing, I18nManager, Keyboard, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Avatar, Badge, Divider, Icon, IconTile } from '@/components/ui';
import { BRAND } from '@/config/brand';
import { hasPermission, type PermissionKey } from '@/features/account/permissions';
import { useAccountPopup } from '@/features/account/popups';
import { Logo } from '@/features/auth/Brand';
import { useMyGroup, useMyPermissions } from '@/features/auth/queries';
import { ROLE_LABELS, type Role, type SessionUser } from '@/features/auth/types';
import { useAskLogout } from '@/features/auth/useAskLogout';
import { ThemePill } from '@/features/settings/ThemePill';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { drawerSectionsFor, type DrawerItem } from './navigation';

type DrawerApi = { open: () => void; close: () => void };

const DrawerContext = createContext<DrawerApi | null>(null);

export function useDrawer(): DrawerApi {
  const api = useContext(DrawerContext);
  if (!api) throw new Error('useDrawer must be used inside DrawerProvider');
  return api;
}

const SLIDE_MS = 240;

export function DrawerProvider({ children }: { children: ReactNode }) {
  const { colors, radius } = useTheme();
  const askLogout = useAskLogout();
  const user = useSession((s) => s.session?.user);
  const window = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));
  const width = Math.min(window.width * 0.84, 340);

  const slide = useCallback(
    (toValue: 0 | 1, done?: () => void) =>
      Animated.timing(progress, { toValue, duration: SLIDE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(done),
    [progress],
  );
  const close = useCallback(
    (then?: () => void) =>
      slide(0, () => {
        setVisible(false);
        then?.();
      }),
    [slide],
  );
  const api = useMemo<DrawerApi>(
    () => ({
      open: () => {
        Keyboard.dismiss();
        setVisible(true);
        slide(1);
      },
      close: () => close(),
    }),
    [close, slide],
  );

  const go = (href: string) => {
    close();
    router.push(href as never);
  };
  // A popup opens once the menu is gone: iOS shows one modal at a time.
  const open = (item: DrawerItem) => ('href' in item ? go(item.href) : close(() => useAccountPopup.getState().show(item.popup)));

  return (
    <DrawerContext.Provider value={api}>
      {children}
      <Modal visible={visible} transparent animationType="none" onRequestClose={() => close()} statusBarTranslucent>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop, opacity: progress }]} />
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <Animated.View
            accessibilityViewIsModal
            style={{
              width,
              backgroundColor: colors.surface,
              borderTopEndRadius: radius.lg,
              borderBottomEndRadius: radius.lg,
              overflow: 'hidden',
              transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [I18nManager.isRTL ? width : -width, 0] }) }],
            }}
          >
            {user ? <DrawerBody user={user} onProfile={() => go('/profile')} onOpen={open} onLogout={() => close(askLogout)} /> : null}
          </Animated.View>
          <Pressable accessibilityRole="button" accessibilityLabel="إغلاق القائمة" style={{ flex: 1 }} onPress={() => close()} />
        </View>
      </Modal>
    </DrawerContext.Provider>
  );
}

function DrawerBody({ user, onProfile, onOpen, onLogout }: { user: SessionUser; onProfile: () => void; onOpen: (item: DrawerItem) => void; onLogout: () => void }) {
  const { colors, radius, spacing, touchTarget } = useTheme();
  const sections = drawerSectionsFor(user.role);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
      <View style={{ padding: spacing.lg, paddingBottom: spacing.md, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Logo size={40} />
          <View style={{ flex: 1 }}>
            <AppText variant="title" weight="heavy" style={{ letterSpacing: 4, writingDirection: 'ltr', alignSelf: 'flex-start' }}>
              {BRAND.wordmark}
            </AppText>
            <AppText variant="caption" color="textMuted">
              منظومة الرصد والفرز الميداني
            </AppText>
          </View>
        </View>
        <UserCard user={user} onPress={onProfile} />
      </View>
      <Divider />

      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
        {sections.map((section, i) => (
          <View key={section.title}>
            {/* The preferences, last, are set apart by a line. */}
            {i > 0 && i === sections.length - 1 ? (
              <View style={{ marginTop: spacing.md }}>
                <Divider />
              </View>
            ) : null}
            <AppText
              variant="caption"
              weight="bold"
              color="textSubtle"
              accessibilityRole="header"
              style={{ paddingHorizontal: spacing.xs, paddingTop: spacing.md, paddingBottom: spacing.xs }}
            >
              {section.title}
            </AppText>
            {section.items.map((item) => (
              <DrawerRow key={item.key} item={item} onPress={() => onOpen(item)} />
            ))}
          </View>
        ))}
      </ScrollView>

      <Divider />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md }}>
        <ThemePill />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="تسجيل الخروج"
          onPress={onLogout}
          style={({ pressed }) => ({
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            minHeight: touchTarget - 4,
            borderRadius: radius.sm,
            borderWidth: 1,
            borderColor: `${colors.danger}66`,
            backgroundColor: pressed ? colors.dangerSoft : 'transparent',
          })}
        >
          <MaterialCommunityIcons name="logout" size={18} color={colors.danger} />
          <AppText variant="label" weight="bold" color="danger">
            تسجيل الخروج
          </AppText>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function DrawerRow({ item, onPress }: { item: DrawerItem; onPress: () => void }) {
  const { colors, radius, spacing, touchTarget } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.label}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: touchTarget + 12,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
        borderRadius: radius.md,
        backgroundColor: pressed ? colors.primarySoft : 'transparent',
      })}
    >
      <IconTile name={item.icon} tone="neutral" size={36} />
      <View style={{ flex: 1 }}>
        <AppText variant="label" weight="semibold">
          {item.label}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {item.about}
        </AppText>
      </View>
      {item.badge ? <Badge text={item.badge} tone="primary" /> : null}
      <Icon name="chevron-left" size={18} color="textSubtle" />
    </Pressable>
  );
}

const ROLE_TONES: Record<Role, 'primary' | 'warning' | 'info'> = { User: 'primary', Admin: 'warning', SuperAdmin: 'info' };

const CARD_PERMISSIONS: [PermissionKey, string][] = [
  ['canSort', 'فرز'],
  ['canManageCheckFiles', 'فحص'],
  ['canUploadDataFiles', 'بيانات'],
];

/** Who is signed in: name, email, role and group, what the account may do. Opens the profile. */
function UserCard({ user, onPress }: { user: SessionUser; onPress: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const permissions = useMyPermissions();
  const group = useMyGroup();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`الملف الشخصي: ${user.fullName}`}
      onPress={onPress}
      style={({ pressed }) => ({
        gap: spacing.sm + 2,
        padding: spacing.md,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.primarySoft : colors.surfaceRaised,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar active size={44} />
        <View style={{ flex: 1, gap: spacing.xxs }}>
          <AppText variant="label" weight="bold" numberOfLines={1}>
            {user.fullName}
          </AppText>
          {user.email ? (
            <AppText variant="caption" color="textMuted" numberOfLines={1}>
              {user.email}
            </AppText>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            <Badge text={ROLE_LABELS[user.role]} tone={ROLE_TONES[user.role]} />
            {group.data ? <Badge text={group.data.groupName} tone="info" /> : null}
          </View>
        </View>
        <Icon name="chevron-left" size={20} color="textMuted" />
      </View>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs + 2,
          borderRadius: radius.sm,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.inset,
        }}
      >
        {/* Nothing until the server has answered: a cross would say "not allowed". */}
        {permissions.data
          ? CARD_PERMISSIONS.map(([key, label]) => {
              const on = user.role === 'SuperAdmin' || hasPermission(permissions.data, key);
              return (
                <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  <Icon name={on ? 'check-circle' : 'close-circle-outline'} size={14} color={on ? 'primary' : 'textSubtle'} />
                  <AppText variant="caption" weight={on ? 'bold' : 'regular'} color={on ? 'primary' : 'textSubtle'}>
                    {label}
                  </AppText>
                </View>
              );
            })
          : null}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <AppText variant="caption" weight="bold" color="primary">
            الملف الشخصي
          </AppText>
          <Icon name="chevron-left" size={16} color="primary" />
        </View>
      </View>
    </Pressable>
  );
}
