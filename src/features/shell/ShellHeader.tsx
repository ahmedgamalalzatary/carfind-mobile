import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui';
import { SubscriptionBanner } from '@/features/account/SubscriptionBanner';
import { OfflineBanner } from '@/features/network/network';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import { useDrawer } from './Drawer';

/**
 * The header of every signed-in screen, as in the first app: a plain green menu button (or back, on a
 * soft tile), the title in the middle and sometimes a button at the end; under it the offline and subscription notices.
 */
export function ShellHeader({ title, back = false, onBack = router.back, trailing }: { title: string; back?: boolean; onBack?: () => void; trailing?: ReactNode }) {
  const { colors, radius, spacing, touchTarget } = useTheme();
  const insets = useSafeAreaInsets();
  const drawer = useDrawer();
  const side = touchTarget - 8;

  const goBack = () => {
    tick.light();
    onBack();
  };

  return (
    <View style={{ backgroundColor: colors.background }}>
      <View style={{ backgroundColor: colors.surface, paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: touchTarget + spacing.sm, paddingHorizontal: spacing.md, gap: spacing.sm }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={back ? 'رجوع' : 'القائمة'}
            onPress={back ? goBack : drawer.open}
            hitSlop={8}
            style={({ pressed }) => ({
              width: side,
              height: side,
              borderRadius: radius.md,
              borderWidth: back ? 1 : 0,
              borderColor: colors.border,
              backgroundColor: back ? colors.surfaceRaised : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            {/* In RTL, "back" points right. */}
            <MaterialCommunityIcons name={back ? 'chevron-right' : 'menu'} size={back ? 26 : 28} color={colors.primary} />
          </Pressable>
          <AppText
            variant="title"
            weight="bold"
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            align="center"
            style={{ flex: 1 }}
          >
            {title}
          </AppText>
          {/* Balances the button so the title sits in the middle. */}
          <View style={{ width: side, alignItems: 'center' }}>{trailing}</View>
        </View>
      </View>
      <OfflineBanner />
      <SubscriptionBanner />
    </View>
  );
}
