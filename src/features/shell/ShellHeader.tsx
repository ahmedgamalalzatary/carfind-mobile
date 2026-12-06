import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui';
import { SubscriptionBanner } from '@/features/account/SubscriptionBanner';
import { OfflineBanner } from '@/features/network/network';
import { useTheme } from '@/theme';

import { useDrawer } from './Drawer';

/**
 * The header of every signed-in screen: menu (or back) on a soft green tile, the title centred as in the
 * first app, then the subscription and offline notices.
 */
export function ShellHeader({ title, back = false }: { title: string; back?: boolean }) {
  const { colors, radius, spacing, touchTarget } = useTheme();
  const insets = useSafeAreaInsets();
  const drawer = useDrawer();
  const side = touchTarget - 6;

  return (
    <View style={{ backgroundColor: colors.surface, paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: touchTarget + spacing.md, paddingHorizontal: spacing.md, gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={back ? 'رجوع' : 'القائمة'}
          onPress={back ? () => router.back() : drawer.open}
          hitSlop={8}
          style={({ pressed }) => ({
            width: side,
            height: side,
            borderRadius: radius.md,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.7 : 1,
          })}
        >
          {/* In RTL, "back" points right. */}
          <MaterialCommunityIcons name={back ? 'chevron-right' : 'menu'} size={back ? 28 : 24} color={colors.primary} />
        </Pressable>
        <AppText variant="title" weight="bold" accessibilityRole="header" numberOfLines={1} align="center" style={{ flex: 1 }}>
          {title}
        </AppText>
        {/* Balances the button so the title sits in the middle. */}
        <View style={{ width: side }} />
      </View>
      <SubscriptionBanner />
      <OfflineBanner />
    </View>
  );
}
