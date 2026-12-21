import { MaterialCommunityIcons } from '@expo/vector-icons';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tick } from '@/lib/haptics';
import { toneColors, toneInk, useTheme, type Tone } from '@/theme';

import { AppText } from './AppText';
import type { IconName } from './Icon';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

type ToastApi = {
  /** A short message at the top; a title above it only when the caller has one worth saying. */
  show: (message: string, tone?: ToastTone, title?: string) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

/** The first app kept every message 2.6 s; problems stay a little longer so they can be read. */
const VISIBLE_MS: Record<ToastTone, number> = { info: 2600, success: 2600, warning: 4000, error: 4000 };

const LOOKS: Record<ToastTone, { tone: Tone; icon: IconName; feel: () => void }> = {
  info: { tone: 'teal', icon: 'information-outline', feel: tick.selection },
  success: { tone: 'success', icon: 'check-circle', feel: tick.light },
  warning: { tone: 'warning', icon: 'alert', feel: tick.medium },
  error: { tone: 'danger', icon: 'alert-circle', feel: tick.heavy },
};

type Shown = { id: number; message: string; tone: ToastTone; title?: string };

/** Messages at the top of the screen, as in the first app (contract 15: success messages are short toasts). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Shown | null>(null);
  const counter = useRef(0);

  const show = useCallback((message: string, tone: ToastTone = 'info', title?: string) => {
    counter.current += 1;
    LOOKS[tone].feel();
    setToast({ id: counter.current, message, tone, title });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), VISIBLE_MS[toast.tone]);
    return () => clearTimeout(timer);
  }, [toast]);

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? <ToastView key={toast.id} {...toast} onClose={() => setToast(null)} /> : null}
    </ToastContext.Provider>
  );
}

function ToastView({ message, tone, title, onClose }: Shown & { onClose: () => void }) {
  const { colors, radius, spacing, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const look = LOOKS[tone];
  const { strong, soft } = toneColors(colors, look.tone);
  const [enter] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 320, easing: Easing.out(Easing.back(1.2)), useNativeDriver: true }).start();
  }, [enter]);

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.layer,
        {
          top: insets.top + spacing.sm,
          paddingHorizontal: spacing.lg,
          opacity: enter,
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }],
        },
      ]}
    >
      <Pressable
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityHint="اضغط للإخفاء"
        onPress={onClose}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          backgroundColor: soft,
          borderRadius: radius.lg,
          borderWidth: 1.3,
          borderColor: `${strong}59`,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.md + 2,
          boxShadow: `${shadows.float}, 0px 5px 18px 0px ${strong}1F`,
        }}
      >
        <View style={[styles.bar, { backgroundColor: strong }]} />
        <View style={[styles.mark, { backgroundColor: `${strong}29`, borderColor: `${strong}4D` }]}>
          <MaterialCommunityIcons name={look.icon} size={20} color={strong} />
        </View>
        <View style={styles.text}>
          {title ? (
            <AppText variant="label" weight="bold" numberOfLines={1} style={{ color: toneInk(colors, look.tone) }}>
              {title}
            </AppText>
          ) : null}
          <AppText variant={title ? 'caption' : 'label'} weight={title ? 'regular' : 'semibold'} numberOfLines={3}>
            {message}
          </AppText>
        </View>
        <MaterialCommunityIcons name="close" size={16} color={strong} accessibilityElementsHidden importantForAccessibility="no" />
      </Pressable>
    </Animated.View>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used inside ToastProvider');
  return api;
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, right: 0 },
  bar: { width: 3.5, alignSelf: 'stretch', minHeight: 30, borderRadius: 2 },
  mark: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
});
