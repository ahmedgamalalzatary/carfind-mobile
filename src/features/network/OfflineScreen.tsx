// The first app's "no internet" page (contract 4), over the whole app. Two things differ from it: it
// waits a few seconds, so a short drop in the field does not cover the screen, and it can be passed,
// since recordings are kept on the phone and work without a connection. It never covers a running
// recording or live check: their stop button must stay in reach. The banner under the header stays.
import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';
import { Animated, BackHandler, Easing, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Card, Icon, useToast, type IconName } from '@/components/ui';
import { useLiveStore } from '@/features/live/store';
import { useRecorderStore } from '@/features/recording/store';
import { ThemePill } from '@/features/settings/ThemePill';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import { isOffline, useIsOffline } from './network';

export const OFFLINE_GRACE_MS = 3000;

export const OFFLINE_TIPS: { icon: IconName; text: string }[] = [
  { icon: 'wifi', text: 'تأكد من تشغيل الواي فاي أو باقة بيانات الجوال' },
  { icon: 'airplane-off', text: 'تأكد من إيقاف تشغيل وضع الطيران' },
  { icon: 'radio-tower', text: 'تأكد من توفر تغطية جيدة للشبكة في موقعك الميداني' },
];

/** Mounted once at the root. Each time the connection drops, the page starts afresh. */
export function OfflineGate() {
  return useIsOffline() ? <WhileOffline /> : null;
}

function WhileOffline() {
  const [due, setDue] = useState(false);
  const [passed, setPassed] = useState(false);
  const recording = useRecorderStore((s) => s.status !== 'idle');
  const live = useLiveStore((s) => s.status !== 'idle');

  useEffect(() => {
    const timer = setTimeout(() => setDue(true), OFFLINE_GRACE_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!due || passed || recording || live) return null;
  return <OfflineScreen onContinue={() => setPassed(true)} />;
}

export function OfflineScreen({ onContinue }: { onContinue: () => void }) {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onContinue();
      return true;
    });
    return () => back.remove();
  }, [onContinue]);

  const retry = async () => {
    tick.medium();
    setChecking(true);
    try {
      // Back online: the gate takes this page away by itself.
      if (isOffline(await NetInfo.refresh())) toast.show('ما زال الاتصال مقطوعاً.', 'warning');
    } finally {
      setChecking(false);
    }
  };

  return (
    <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
      <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger, boxShadow: `0px 0px 6px 1px ${colors.danger}` }} />
            <AppText variant="label" weight="bold" color="textMuted">
              غير متصل
            </AppText>
          </View>
          <ThemePill />
        </View>

        <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm }}>
          <PulsingMark />
          <AppText variant="title" weight="bold" align="center" accessibilityRole="header" style={{ marginTop: spacing.lg }}>
            لا يوجد اتصال بالإنترنت
          </AppText>
          <AppText variant="label" color="textMuted" align="center">
            تعذر الاتصال بالخادم. فعّل الواي فاي أو باقة البيانات لمزامنة عملياتك الميدانية.
          </AppText>
          <Card style={{ alignSelf: 'stretch', marginTop: spacing.lg }}>
            {OFFLINE_TIPS.map((tip) => (
              <View key={tip.text} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Icon name={tip.icon} size={18} color="primary" />
                <AppText variant="label" color="textMuted" style={{ flex: 1 }}>
                  {tip.text}
                </AppText>
              </View>
            ))}
          </Card>
        </ScrollView>
      </SafeAreaView>

      <SafeAreaView
        edges={['bottom', 'left', 'right']}
        style={{ backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border }}
      >
        <View style={{ padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.xs }}>
          <Button
            label={checking ? 'جارٍ التحقق من الاتصال...' : 'إعادة المحاولة والاتصال'}
            icon="refresh"
            loading={checking}
            onPress={() => void retry()}
            fullWidth
          />
          <Button label="المتابعة بدون اتصال" variant="quiet" onPress={onContinue} fullWidth />
        </View>
      </SafeAreaView>
    </View>
  );
}

/** The red "no wifi" mark with a ring that grows and fades. */
function PulsingMark() {
  const { colors } = useTheme();
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.mark}>
      <Animated.View
        style={[
          styles.ring,
          {
            borderColor: colors.danger,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }],
          },
        ]}
      />
      <View style={[styles.disc, { backgroundColor: colors.dangerSoft, borderColor: `${colors.danger}99`, boxShadow: `0px 0px 24px 4px ${colors.danger}26` }]}>
        <Icon name="wifi-off" size={44} color="danger" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { width: 146, height: 146, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 100, height: 100, borderRadius: 50, borderWidth: 2.5 },
  disc: { width: 96, height: 96, borderRadius: 48, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
