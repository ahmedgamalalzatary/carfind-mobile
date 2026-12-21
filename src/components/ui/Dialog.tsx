import { MaterialCommunityIcons } from '@expo/vector-icons';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, StyleSheet, View } from 'react-native';

import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import { IconTile, type IconName } from './Icon';

export type DialogProps = {
  visible: boolean;
  title: string;
  message?: string;
  /** What is being deleted, shown in its own box under the title (a file name, "مهمة فرز (391 لوحة)"). */
  itemName?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** The first app's delete popup: red, centred, and a tap as it opens. */
  destructive?: boolean;
  /** Destructive: the icon in the red circle (a bin by default). Otherwise: the icon beside the title. */
  icon?: IconName;
  /** Something is off and has to be put right first: this icon in a red ring over a centred text, a normal confirm. */
  mark?: IconName;
  /** Red confirm without the delete look (sign out). */
  danger?: boolean;
  /** Amber edge, icon and confirm: something to know and act on, nothing lost. */
  tone?: 'warning';
  /** The icon on the confirm button (a tick or a bin by default). */
  confirmIcon?: IconName;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
};

/**
 * The first app's popups. A delete: a red ring with the icon, the title, the item in a box and the
 * message, all centred. Any other question: the icon beside the title, the message under it. Both end
 * in a quiet cancel and the confirm button, which is the wider of the two.
 */
export function Dialog({
  visible,
  title,
  message,
  itemName,
  confirmLabel,
  cancelLabel = 'إلغاء',
  destructive = false,
  icon,
  mark,
  danger = false,
  tone,
  confirmIcon,
  onConfirm,
  onCancel,
  children,
}: DialogProps) {
  const { colors, radius, spacing, shadows } = useTheme();
  const red = destructive || danger;
  const amber = tone === 'warning' && !red;

  useEffect(() => {
    if (visible && destructive) tick.medium();
    else if (visible && mark) tick.heavy();
  }, [visible, destructive, mark]);

  const cancel = () => {
    tick.selection();
    onCancel();
  };
  const confirm = () => {
    if (destructive) tick.heavy();
    onConfirm();
  };
  const label = confirmLabel ?? (destructive ? 'تأكيد الحذف' : 'تأكيد');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={[styles.center, { backgroundColor: colors.backdrop, padding: spacing.xl }]}>
        <View
          accessibilityViewIsModal
          style={[
            styles.box,
            {
              backgroundColor: colors.surface,
              borderColor: red ? `${colors.danger}4D` : amber ? `${colors.warning}4D` : colors.border,
              borderRadius: radius.xl,
              paddingHorizontal: spacing.xl,
              paddingTop: spacing.xl,
              paddingBottom: spacing.lg,
              gap: spacing.md,
              boxShadow: shadows.float,
            },
          ]}
        >
          {destructive || mark ? (
            <>
              <View
                style={{
                  alignSelf: 'center',
                  padding: 14,
                  borderRadius: radius.pill,
                  backgroundColor: colors.dangerSoft,
                  borderWidth: 1.5,
                  borderColor: `${colors.danger}4D`,
                  boxShadow: `0px 0px 16px 2px ${colors.danger}2E`,
                }}
              >
                <MaterialCommunityIcons name={mark ?? icon ?? 'delete-forever'} size={32} color={colors.danger} />
              </View>
              <AppText variant="title" weight="bold" align="center" accessibilityRole="header">
                {title}
              </AppText>
            </>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              {icon ? <IconTile name={icon} tone={red ? 'danger' : amber ? 'warning' : 'primary'} size={44} /> : null}
              <AppText variant="title" weight="bold" accessibilityRole="header" style={{ flex: 1 }}>
                {title}
              </AppText>
            </View>
          )}
          {itemName ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                paddingHorizontal: spacing.md + 2,
                paddingVertical: spacing.sm + 2,
                borderRadius: radius.sm + 2,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.inset,
              }}
            >
              <MaterialCommunityIcons name="file-document-outline" size={18} color={colors.textSubtle} />
              <AppText variant="label" weight="semibold" numberOfLines={2} style={{ flex: 1 }}>
                {itemName}
              </AppText>
            </View>
          ) : null}
          {message ? (
            <AppText variant="label" color="textMuted" align={destructive || mark ? 'center' : undefined}>
              {message}
            </AppText>
          ) : null}
          {children}
          <View style={[styles.actions, { gap: spacing.sm }]}>
            <Button label={cancelLabel} onPress={cancel} variant="quiet" style={{ flex: 2 }} />
            <Button
              label={label}
              icon={confirmIcon ?? (destructive ? 'trash-can-outline' : 'check')}
              onPress={confirm}
              variant={red ? 'danger' : amber ? 'warning' : 'primary'}
              style={{ flex: 3 }}
            />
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
  box: { width: '100%', maxWidth: 420, borderWidth: 1.2 },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
});
