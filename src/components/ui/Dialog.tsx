import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Modal, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import { IconTile, type IconName } from './Icon';

export type DialogProps = {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button, for deletes and other actions that cannot be undone. */
  destructive?: boolean;
  /** An icon above the title; destructive dialogs get a warning one by default. */
  icon?: IconName;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
};

export function Dialog({
  visible,
  title,
  message,
  confirmLabel = 'تأكيد',
  cancelLabel = 'إلغاء',
  destructive = false,
  icon,
  onConfirm,
  onCancel,
  children,
}: DialogProps) {
  const { colors, radius, spacing, shadows } = useTheme();
  const shownIcon = icon ?? (destructive ? 'alert-outline' : undefined);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={[styles.center, { backgroundColor: colors.backdrop, padding: spacing.xl }]}>
        <View
          accessibilityViewIsModal
          style={[
            styles.box,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radius.xl,
              padding: spacing.xl,
              gap: spacing.md,
              boxShadow: shadows.float,
            },
          ]}
        >
          {shownIcon ? <IconTile name={shownIcon} tone={destructive ? 'danger' : 'primary'} size={48} /> : null}
          <AppText variant="title" weight="bold" accessibilityRole="header">
            {title}
          </AppText>
          {message ? <AppText color="textMuted">{message}</AppText> : null}
          {children}
          <View style={[styles.actions, { gap: spacing.sm }]}>
            <Button label={cancelLabel} onPress={onCancel} variant="secondary" style={styles.action} />
            <Button label={confirmLabel} onPress={onConfirm} variant={destructive ? 'danger' : 'primary'} style={styles.action} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export type ConfirmRequest = Omit<DialogProps, 'visible' | 'onConfirm' | 'onCancel' | 'children'>;

const ConfirmContext = createContext<((request: ConfirmRequest) => Promise<boolean>) | null>(null);

/** Lets any screen ask `await confirm({...})` before a destructive action (contract 0). */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const resolver = useRef<((answer: boolean) => void) | null>(null);

  const confirm = useCallback((next: ConfirmRequest) => {
    resolver.current?.(false);
    setRequest(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const answer = (yes: boolean) => {
    resolver.current?.(yes);
    resolver.current = null;
    setRequest(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request ? <Dialog visible {...request} onConfirm={() => answer(true)} onCancel={() => answer(false)} /> : null}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error('useConfirm must be used inside ConfirmProvider');
  return confirm;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  box: { width: '100%', maxWidth: 420, borderWidth: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  action: { flexGrow: 1, flexBasis: 120 },
});
