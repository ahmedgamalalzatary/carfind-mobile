import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

import { AppText } from './AppText';

export type ToastTone = 'info' | 'success' | 'error';

type ToastApi = { show: (message: string, tone?: ToastTone) => void };

const ToastContext = createContext<ToastApi | null>(null);

const VISIBLE_MS = 3500;

/** Short messages at the top of the screen (contract 15: success messages are short toasts). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string; tone: ToastTone } | null>(null);
  const counter = useRef(0);

  const show = useCallback((message: string, tone: ToastTone = 'info') => {
    counter.current += 1;
    setToast({ id: counter.current, message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? <ToastView key={toast.id} message={toast.message} tone={toast.tone} /> : null}
    </ToastContext.Provider>
  );
}

function ToastView({ message, tone }: { message: string; tone: ToastTone }) {
  const { colors, radius, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const edge = tone === 'success' ? colors.success : tone === 'error' ? colors.danger : colors.primary;
  return (
    <View pointerEvents="none" style={[styles.layer, { top: insets.top + spacing.sm, paddingHorizontal: spacing.lg }]}>
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{
          backgroundColor: colors.surfaceRaised,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          borderStartWidth: 4,
          borderStartColor: edge,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.lg,
        }}
      >
        <AppText>{message}</AppText>
      </View>
    </View>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used inside ToastProvider');
  return api;
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, right: 0 },
});
