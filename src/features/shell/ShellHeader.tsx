import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui';
import { SubscriptionBanner } from '@/features/account/SubscriptionBanner';
import { OfflineBanner } from '@/features/network/network';
import { useTheme } from '@/theme';

import { useDrawer } from './Drawer';

/** The header of every signed-in screen: menu (or back), title, then the subscription and offline notices. */
export function ShellHeader({ title, back = false }: { title: string; back?: boolean }) {
  const { colors, spacing, touchTarget } = useTheme();
  const insets = useSafeAreaInsets();
  const drawer = useDrawer();

  return (
    <View style={{ backgroundColor: colors.surface, paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: touchTarget + spacing.sm, paddingHorizontal: spacing.sm, gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={back ? 'رجوع' : 'القائمة'}
          onPress={back ? () => router.back() : drawer.open}
          hitSlop={8}
          style={{ width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' }}
        >
          {/* In RTL, "back" points right. */}
          <MaterialCommunityIcons name={back ? 'arrow-right' : 'menu'} size={26} color={colors.text} />
        </Pressable>
        <AppText variant="title" weight="bold" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </AppText>
      </View>
      <SubscriptionBanner />
      <OfflineBanner />
    </View>
  );
}
