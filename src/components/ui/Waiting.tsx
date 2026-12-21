import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import type { IconName } from './Icon';
import { Spinner } from './States';

const TRACK = 150;

/** A bar with a stripe running across it: something is happening, no percentage known. */
function RunningBar() {
  const { colors } = useTheme();
  const [run] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(run, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [run]);
  return (
    <View style={{ width: TRACK, height: 3.5, borderRadius: 4, overflow: 'hidden', backgroundColor: `${colors.primary}26` }}>
      <Animated.View
        style={{
          width: TRACK * 0.4,
          height: '100%',
          borderRadius: 4,
          backgroundColor: colors.primary,
          transform: [{ translateX: run.interpolate({ inputRange: [0, 1], outputRange: [-TRACK * 0.4, TRACK] }) }],
        }}
      />
    </View>
  );
}

/**
 * The first app's "please wait" popup while a file is prepared: the spinner round an icon, what is
 * happening, a running bar, and a way out so the screen is never stuck.
 */
export function WaitingDialog({
  visible,
  message,
  title,
  icon = 'cloud-sync',
  actionLabel = 'إلغاء',
  onAction,
}: {
  visible: boolean;
  message: string;
  title?: string;
  icon?: IconName;
  actionLabel?: string;
  onAction: () => void;
}) {
  const { colors, radius, spacing, shadows } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onAction} statusBarTranslucent>
      <View style={[styles.center, { backgroundColor: colors.backdrop, padding: spacing.xl }]}>
        <View
          accessibilityViewIsModal
          accessibilityLiveRegion="polite"
          style={[
            styles.box,
            {
              backgroundColor: colors.surface,
              borderColor: `${colors.primary}40`,
              borderRadius: radius.xl,
              padding: spacing.xl,
              gap: spacing.md,
              boxShadow: `${shadows.float}, 0px 0px 28px 2px ${colors.primary}14`,
            },
          ]}
        >
          <View style={[styles.ring, { backgroundColor: `${colors.primary}14`, borderColor: `${colors.primary}33` }]}>
            <Spinner size={52} icon={icon} />
          </View>
          {title ? (
            <AppText weight="bold" align="center" accessibilityRole="header">
              {title}
            </AppText>
          ) : null}
          <AppText variant="label" weight="semibold" color="textMuted" align="center">
            {message}
          </AppText>
          <RunningBar />
          <Button label={actionLabel} onPress={onAction} variant="ghost" size="sm" />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  box: { width: '100%', maxWidth: 320, borderWidth: 1.5, alignItems: 'center' },
  ring: { width: 64, height: 64, borderRadius: 32, borderWidth: 1.2, alignItems: 'center', justifyContent: 'center' },
});
