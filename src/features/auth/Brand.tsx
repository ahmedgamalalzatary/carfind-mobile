import { View } from 'react-native';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme';

/** The app name and tagline (contract 3), on the splash and the login screen. */
export function Brand() {
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: spacing.sm }}>
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{
          width: 72,
          height: 72,
          borderRadius: radius.lg,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppText variant="headline" weight="bold" color="textOnPrimary">
          ك
        </AppText>
      </View>
      <AppText variant="headline" weight="bold" accessibilityRole="header">
        كارفايند
      </AppText>
      <AppText color="textMuted">تسجيل • تشييك • موقع • فرز</AppText>
    </View>
  );
}

/** Shown while the saved session is read at start. */
export function SplashView() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
      <Brand />
    </View>
  );
}
