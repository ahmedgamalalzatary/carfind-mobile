// The voice panel over the foot of the live check page, as in the first app. Ready: the green "رصد مباشر"
// button, or what is missing before it can start. Running: how long, the network, a wave that moves with the
// voice, and "إنهاء". Messages about the session stay here until read: a driver looks when the road allows.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, View } from 'react-native';

import { AppText, Banner, Icon, VoiceWave, type IconName } from '@/components/ui';
import { formatDuration } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import type { GpsState, NetworkQuality } from './hooks';
import { NetworkPill } from './LiveCards';
import { WEAK_NETWORK_HINT } from './rules';
import { useLiveStore } from './store';

export const START_LABEL = 'بدء التشييك المباشر';
export const GPS_LOCKED = 'تفعيل الـ GPS لبدء التشييك المباشر';
export const NO_REFERENCE = 'لا يوجد ملف تشييك نشط';
export const LISTEN_HINT = 'انطق اللوحة كاملة بصوت واضح (قل «تعديل» للتصحيح)';

/** Seconds since the session started, counted while it is on the screen. */
function Elapsed() {
  const startedAt = useLiveStore((s) => s.startedAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs + 2,
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: spacing.xxs,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceRaised,
      }}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.danger }} />
      <AppText variant="label" weight="heavy" accessibilityLabel="مدة الجلسة" style={{ letterSpacing: 1, writingDirection: 'ltr' }}>
        {formatDuration(startedAt === null ? 0 : (now - startedAt) / 1000)}
      </AppText>
    </View>
  );
}

/** A dot that breathes while the microphone listens. */
function LiveDot() {
  const { colors } = useTheme();
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.35, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary, opacity: pulse, boxShadow: `0px 0px 8px 1px ${colors.primary}B0` }} />;
}

type Props = {
  gps: { state: GpsState; fix: () => Promise<void> };
  noReference: boolean;
  network: NetworkQuality;
  level: () => number;
  onStart: () => void;
  onStop: () => void;
  onFiles: () => void;
  onNetwork: () => void;
};

export function LiveDock(props: Props) {
  const { spacing } = useTheme();
  const status = useLiveStore((s) => s.status);
  const notice = useLiveStore((s) => s.notice);
  const setNotice = useLiveStore((s) => s.setNotice);
  if (status !== 'idle' && status !== 'connecting') return <Listening {...props} />;
  return (
    <View style={{ gap: spacing.md }} pointerEvents="box-none">
      {notice ? <Banner tone={notice.tone} message={notice.text} onDismiss={() => setNotice(null)} /> : null}
      <StartButton {...props} starting={status === 'connecting'} />
    </View>
  );
}

function StartButton({ gps, noReference, onStart, onFiles, starting }: Props & { starting: boolean }) {
  const { colors, radius, spacing } = useTheme();
  const noGps = gps.state !== 'ready';
  const [icon, shown, label, press]: [IconName, string, string, () => void] = noReference
    ? ['file-alert-outline', NO_REFERENCE, NO_REFERENCE, onFiles]
    : noGps
      ? ['map-marker-off', gps.state === 'checking' ? 'جارٍ التحقق من الموقع…' : 'GPS مغلق (اضغط للتفعيل)', GPS_LOCKED, () => void gps.fix()]
      : ['microphone', 'رصد مباشر', START_LABEL, onStart];
  const locked = noReference || noGps;
  const waiting = starting || (!noReference && gps.state === 'checking');
  const ink = locked && !starting ? 'textMuted' : 'textOnPrimary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={starting ? 'جارٍ بدء الجلسة' : label}
      accessibilityState={{ disabled: waiting, busy: waiting }}
      disabled={waiting}
      onPress={() => {
        tick.heavy();
        press();
      }}
      style={({ pressed }) => ({
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 56,
        paddingHorizontal: spacing.xl,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: locked && !starting ? colors.border : colors.primary,
        backgroundColor: locked && !starting ? colors.surfaceRaised : pressed ? colors.primaryPressed : colors.primary,
        boxShadow: locked && !starting ? `0px 4px 14px 0px ${colors.shadow}` : `0px 4px 16px 0px ${colors.primary}66`,
        transform: [{ scale: pressed ? 0.95 : 1 }],
      })}
    >
      {waiting ? (
        <ActivityIndicator color={colors[ink]} />
      ) : (
        <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: `${colors[ink]}26` }}>
          <Icon name={icon} size={20} color={ink} />
        </View>
      )}
      <AppText weight="bold" color={ink}>
        {starting ? 'جارٍ بدء الجلسة…' : shown}
      </AppText>
    </Pressable>
  );
}

function Listening({ network, level, onStop, onNetwork }: Props) {
  const { colors, radius, spacing, shadows } = useTheme();
  const status = useLiveStore((s) => s.status);
  const notice = useLiveStore((s) => s.notice);
  const stopping = status === 'stopping';
  const slow = network.level === 'weak' || network.level === 'offline';
  return (
    <View
      style={{
        gap: spacing.md,
        padding: spacing.lg,
        borderRadius: radius.xl,
        borderWidth: 1.5,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        boxShadow: shadows.float,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <LiveDot />
        <AppText variant="label" weight="bold" color="primaryText" numberOfLines={1} style={{ flex: 1 }} accessibilityLiveRegion="polite">
          {stopping ? 'ننتظر آخر اللوحات…' : status === 'reconnecting' ? 'جارٍ إعادة الاتصال…' : 'رصد صوتي ذكي مباشر'}
        </AppText>
        <NetworkPill network={network} onPress={onNetwork} />
        <Elapsed />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <VoiceWave level={level} paused={stopping} tone="primary" />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="إنهاء"
          accessibilityState={{ disabled: stopping, busy: stopping }}
          disabled={stopping}
          onPress={() => {
            tick.heavy();
            onStop();
          }}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            minWidth: 104,
            minHeight: 52,
            paddingHorizontal: spacing.lg,
            borderRadius: radius.lg,
            backgroundColor: colors.danger,
            boxShadow: `0px 3px 10px 0px ${colors.danger}61`,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          {stopping ? (
            <ActivityIndicator color={colors.textOnPrimary} />
          ) : (
            <>
              <Icon name="stop" size={22} color="textOnPrimary" />
              <AppText weight="bold" color="textOnPrimary">
                إنهاء
              </AppText>
            </>
          )}
        </Pressable>
      </View>
      {notice ? (
        <Banner tone={notice.tone} message={notice.text} />
      ) : slow && !stopping ? (
        <Banner tone="warning" message={WEAK_NETWORK_HINT} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.surfaceRaised }}>
          <Icon name="microphone-outline" size={16} color="primary" />
          <AppText variant="caption" weight="semibold" color="textMuted" align="center" style={{ flexShrink: 1 }}>
            {LISTEN_HINT}
          </AppText>
        </View>
      )}
    </View>
  );
}
