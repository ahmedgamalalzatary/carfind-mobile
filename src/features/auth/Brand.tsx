import { Image, View } from 'react-native';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme';

const LOGO_DARK = require('../../../assets/images/logo.png');
const LOGO_LIGHT = require('../../../assets/images/logo-light.png');

/** The car-and-pin emblem for the current theme. */
export function Logo({ width = 200 }: { width?: number }) {
  const { scheme } = useTheme();
  return (
    <Image
      source={scheme === 'dark' ? LOGO_DARK : LOGO_LIGHT}
      style={{ width, height: Math.round(width * 0.6) }}
      resizeMode="contain"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

/**
 * The app's mark (contract 3): the emblem, the CARFIND wordmark with its green tagline as in the first
 * app, and the Arabic tagline. Screen readers hear the Arabic name, كارفايند.
 */
export function Brand({ compact = false }: { compact?: boolean }) {
  const { spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: spacing.xxs }}>
      <Logo width={compact ? 120 : 200} />
      <View accessible accessibilityRole="header" accessibilityLabel="كارفايند" style={{ alignItems: 'center', marginTop: spacing.sm }}>
        <AppText variant={compact ? 'headline' : 'display'} weight="heavy" align="center" style={{ letterSpacing: 4, writingDirection: 'ltr' }}>
          CARFIND
        </AppText>
        <AppText variant="caption" weight="bold" color="primary" align="center" style={{ letterSpacing: 2.5, writingDirection: 'ltr' }}>
          REGISTER · CHECK · LOCATION · SORT
        </AppText>
      </View>
      <AppText variant="label" color="textMuted" align="center">
        تسجيل • تشييك • موقع • فرز
      </AppText>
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
