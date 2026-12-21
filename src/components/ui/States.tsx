import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { toneColors, useTheme, type Tone } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import type { IconName } from './Icon';

/** A value that runs 0 → 1 again and again (native driver). */
function useLoop(ms: number) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [value, ms]);
  return value;
}

/** An open ring that turns: two coloured sides of a circle, the rest clear. */
function Arc({ size, width, color, turn, reverse = false }: { size: number; width: number; color: string; turn: Animated.Value; reverse?: boolean }) {
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: reverse ? ['0deg', '-360deg'] : ['0deg', '360deg'] });
  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: width,
        borderColor: 'transparent',
        borderTopColor: color,
        borderEndColor: color,
        transform: [{ rotate }],
      }}
    />
  );
}

/**
 * The first app's spinner: a green arc and a teal arc turning opposite ways round a glowing dot. Also
 * used inside the "please wait" popup, with an icon in place of the dot.
 */
export function Spinner({ size = 54, icon }: { size?: number; icon?: IconName }) {
  const { colors } = useTheme();
  const turn = useLoop(1400);
  // The inner arc turns the other way, 1.4 times as fast.
  const innerTurn = useLoop(1000);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Arc size={size} width={3} color={colors.primary} turn={turn} />
      <Arc size={size * 0.65} width={2.5} color={colors.teal} turn={innerTurn} reverse />
      {icon ? (
        <MaterialCommunityIcons name={icon} size={size * 0.4} color={colors.primary} />
      ) : (
        <View
          style={{
            width: size * 0.22,
            height: size * 0.22,
            borderRadius: size * 0.11,
            backgroundColor: colors.primary,
            boxShadow: `0px 0px 10px 2px ${colors.primary}80`,
          }}
        />
      )}
    </View>
  );
}

/** Rings that grow and fade out round the spinner, two at a time. */
function RadarWave({ size, wave, offset }: { size: number; wave: Animated.Value; offset: number }) {
  const { colors } = useTheme();
  const progress = Animated.modulo(Animated.add(wave, offset), 1);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1.5,
        borderColor: colors.primary,
        opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
        transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }],
      }}
    />
  );
}

/** A page still loading: the radar and what is being prepared, in a small pill. */
export function LoadingState({ label = 'جارٍ التحميل' }: { label?: string }) {
  const { colors, radius, spacing } = useTheme();
  const wave = useLoop(1800);
  const size = 70;
  return (
    <View style={[styles.center, { gap: spacing.xl, padding: spacing.xl }]} accessibilityLiveRegion="polite">
      <View style={{ width: size + 40, height: size + 40, alignItems: 'center', justifyContent: 'center' }}>
        <RadarWave size={size + 20} wave={wave} offset={0} />
        <RadarWave size={size + 20} wave={wave} offset={0.5} />
        <Spinner size={size} />
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm + 2,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surfaceRaised,
        }}
      >
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary, boxShadow: `0px 0px 6px 1px ${colors.primary}99` }} />
        <AppText variant="label" weight="semibold" align="center" numberOfLines={2}>
          {label}
        </AppText>
      </View>
    </View>
  );
}

/** The large icon on a soft circle that heads an empty state. */
function StateMark({ icon, tone }: { icon: IconName; tone: Tone }) {
  const { colors } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  return (
    <View style={[styles.mark, { backgroundColor: soft }]}>
      <MaterialCommunityIcons name={icon} size={46} color={strong} />
    </View>
  );
}

/** Nothing to show yet: a green mark, what is missing, and what to do next. */
export function EmptyState({
  title,
  hint,
  action,
  icon = 'tray-remove',
}: {
  title: string;
  hint?: string;
  action?: { label: string; onPress: () => void };
  icon?: IconName;
}) {
  const { spacing } = useTheme();
  return (
    <View style={[styles.center, { gap: spacing.sm, padding: spacing.xl }]}>
      <StateMark icon={icon} tone="primary" />
      <AppText variant="title" weight="bold" align="center">
        {title}
      </AppText>
      {hint ? (
        <AppText variant="label" color="textMuted" align="center">
          {hint}
        </AppText>
      ) : null}
      {action ? <Button label={action.label} onPress={action.onPress} variant="secondary" style={{ marginTop: spacing.sm }} /> : null}
    </View>
  );
}

/** A failed load: the red mark, the Arabic message from ApiError, and a retry when it may help. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={[styles.center, { gap: spacing.md, padding: spacing.xl }]} accessibilityLiveRegion="polite">
      <MaterialCommunityIcons name="alert-circle-outline" size={56} color={colors.danger} />
      <AppText color="textMuted" align="center">
        {message}
      </AppText>
      {onRetry ? <Button label="إعادة المحاولة" onPress={onRetry} icon="refresh" style={{ marginTop: spacing.xs }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 104, height: 104, borderRadius: 52, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
});
