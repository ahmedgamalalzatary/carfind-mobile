import { useEffect, useState } from 'react';
import { Animated, Easing, Image, View } from 'react-native';

import { AppText, Spinner } from '@/components/ui';
import { useTheme } from '@/theme';

const LOGO_DARK = require('../../../assets/images/logo.png');
const LOGO_LIGHT = require('../../../assets/images/logo-light.png');

/** The car-and-pin emblem for the current theme. */
export function Logo({ width = 210 }: { width?: number }) {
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
 * The app's mark (contract 3), as in the first app: the emblem, the CAR FIND wordmark, its green
 * tagline and the Arabic one. `large` is the splash. Screen readers hear the Arabic name, كارفايند.
 */
export function Brand({ large = false }: { large?: boolean }) {
  const { spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: spacing.xxs }}>
      <Logo width={large ? 240 : 210} />
      <View accessible accessibilityRole="header" accessibilityLabel="كارفايند" style={{ alignItems: 'center', marginTop: large ? spacing.xl : spacing.md }}>
        <AppText variant={large ? 'hero' : 'display'} weight="heavy" align="center" style={{ letterSpacing: large ? 4 : 3, writingDirection: 'ltr' }}>
          CAR FIND
        </AppText>
        <AppText
          variant={large ? 'label' : 'caption'}
          weight="bold"
          color="primary"
          align="center"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ letterSpacing: 2.2, writingDirection: 'ltr' }}
        >
          REGISTER • CHECK • LOCATION • SORT
        </AppText>
      </View>
      <AppText variant="label" color="textMuted" align="center">
        تسجيل • تشييك • موقع • فرز
      </AppText>
    </View>
  );
}

/** Shown while the saved session is read at start: the mark grows into place over a spinner. */
export function SplashView() {
  const { colors, spacing } = useTheme();
  const [enter] = useState(() => new Animated.Value(0.82));

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [enter]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, backgroundColor: colors.background }}>
      <Animated.View style={{ alignItems: 'center', gap: spacing.xxxl, transform: [{ scale: enter }] }}>
        <Brand large />
        <Spinner size={38} />
      </Animated.View>
    </View>
  );
}
