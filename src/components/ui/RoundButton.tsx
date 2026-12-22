import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';
import type { IconName } from './Icon';

export type RoundButtonProps = {
  label: string;
  /** What a screen reader says, when the drawn label is shorter. */
  accessibilityLabel?: string;
  icon: IconName;
  onPress?: () => void;
  tone?: 'primary' | 'danger' | 'warning';
  disabled?: boolean;
  loading?: boolean;
  /** Diameter of the circle. */
  size?: number;
  /** The label under the icon inside the circle, as on the first app's record button. */
  inside?: boolean;
  /** Breathes slowly while something runs. */
  pulse?: boolean;
};

/**
 * The big round action of a field screen (start recording, start listening, stop), as in the first
 * app: an icon in a glowing circle with its label. Disabled, it turns grey and says why.
 */
export function RoundButton({ label, accessibilityLabel, icon, onPress, tone = 'primary', disabled = false, loading = false, size = 112, inside = false, pulse = false }: RoundButtonProps) {
  const { colors, spacing } = useTheme();
  const [scale] = useState(() => new Animated.Value(1));
  const inactive = disabled || loading;
  const strong = colors[tone];
  const halo = tone === 'danger' ? colors.dangerSoft : tone === 'warning' ? colors.warningSoft : colors.primarySoft;
  const fill = inactive ? colors.surfaceRaised : strong;
  const ink = inactive ? colors.textSubtle : colors.textOnPrimary;

  useEffect(() => {
    if (!pulse) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.07, duration: 1000, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 1000, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      scale.setValue(1);
    };
  }, [pulse, scale]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => ({ alignItems: 'center', gap: spacing.sm, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <Animated.View
        collapsable={false}
        style={{
          width: size + 20,
          height: size + 20,
          borderRadius: (size + 20) / 2,
          backgroundColor: inactive ? 'transparent' : halo,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale }],
        }}
      >
        <Animated.View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: fill,
            borderWidth: inactive ? 1.5 : 0,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.xxs,
            boxShadow: inactive ? undefined : `0px 8px 24px 0px ${strong}55`,
          }}
        >
          {loading ? (
            <ActivityIndicator color={ink} size="large" />
          ) : (
            <MaterialCommunityIcons name={icon} size={Math.round(size * (inside ? 0.3 : 0.38))} color={ink} />
          )}
          {inside && !loading ? (
            <AppText variant="label" weight="bold" align="center" numberOfLines={1} adjustsFontSizeToFit style={{ color: ink, maxWidth: size - spacing.lg }}>
              {label}
            </AppText>
          ) : null}
        </Animated.View>
      </Animated.View>
      {inside ? null : (
        <AppText weight="bold" align="center" color={inactive ? 'textMuted' : tone}>
          {label}
        </AppText>
      )}
    </Pressable>
  );
}
