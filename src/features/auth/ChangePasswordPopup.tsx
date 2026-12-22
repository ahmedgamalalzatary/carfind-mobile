// Change password (contract 3), the first app's popup: current, new, confirm. The backend asks for 8 to
// 128 characters and a new password different from the current one. What goes wrong is said inside the
// popup, where the first app put a message behind it.
import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Banner, Button, IconTile, Popup, TextField, useToast } from '@/components/ui';
import { useTheme } from '@/theme';

import { changePassword } from './api';

export const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;

type Errors = { current?: string; next?: string; confirm?: string };

function validate(current: string, next: string, confirm: string): Errors {
  const errors: Errors = {};
  if (!current) errors.current = 'يرجى إدخال كلمة المرور الحالية';
  if (!next) errors.next = 'يرجى إدخال كلمة المرور الجديدة';
  else if (next.length < MIN_PASSWORD) errors.next = `كلمة المرور يجب ألا تقل عن ${MIN_PASSWORD} أحرف`;
  else if (next === current) errors.next = 'اختر كلمة مرور مختلفة عن الحالية';
  if (!confirm) errors.confirm = 'يرجى تأكيد كلمة المرور الجديدة';
  else if (confirm !== next) errors.confirm = 'كلمتا المرور غير متطابقتين';
  return errors;
}

function messageFor(error: unknown): string {
  const apiError = toApiError(error);
  if (apiError.status === 400 && /الحالي/.test(apiError.serverMessage ?? '')) return 'كلمة المرور الحالية غير صحيحة.';
  return apiError.message;
}

export function ChangePasswordPopup({ onClose }: { onClose: () => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const nextRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  const submit = async () => {
    if (busyRef.current) return;
    const found = validate(current, next, confirm);
    setErrors(found);
    setProblem(null);
    if (found.current || found.next || found.confirm) return;

    busyRef.current = true;
    setBusy(true);
    try {
      await changePassword(api(), { currentPassword: current, newPassword: next });
      onClose();
      toast.show('تم تغيير كلمة المرور بنجاح', 'success', 'الأمان والحساب');
    } catch (error) {
      setProblem(messageFor(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const close = () => {
    if (!busyRef.current) onClose();
  };

  const password = { secure: true, ltr: true, autoCapitalize: 'none', autoCorrect: false, maxLength: MAX_PASSWORD, editable: !busy } as const;

  return (
    <Popup
      form
      onClose={close}
      header={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <IconTile name="lock-reset" tone="teal" size={46} />
          <View style={{ flex: 1 }}>
            <AppText variant="title" weight="bold" accessibilityRole="header">
              تغيير كلمة المرور
            </AppText>
            <AppText variant="caption" color="textMuted">
              {`أدخل كلمة المرور الحالية ثم الجديدة (${MIN_PASSWORD} أحرف على الأقل)`}
            </AppText>
          </View>
        </View>
      }
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label="إلغاء" variant="secondary" onPress={close} disabled={busy} style={{ flex: 1, paddingHorizontal: spacing.sm }} />
          <Button
            label={busy ? 'جارٍ التحديث…' : 'تحديث كلمة المرور'}
            icon="check"
            variant="teal"
            onPress={() => void submit()}
            loading={busy}
            style={{ flex: 2, paddingHorizontal: spacing.sm }}
          />
        </View>
      }
    >
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <TextField
        {...password}
        label="كلمة المرور الحالية"
        icon="key-variant"
        value={current}
        onChangeText={setCurrent}
        error={errors.current}
        autoComplete="current-password"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => nextRef.current?.focus()}
      />
      <TextField
        {...password}
        ref={nextRef}
        label="كلمة المرور الجديدة"
        icon="lock-outline"
        value={next}
        onChangeText={setNext}
        error={errors.next}
        autoComplete="new-password"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => confirmRef.current?.focus()}
      />
      <TextField
        {...password}
        ref={confirmRef}
        label="تأكيد كلمة المرور الجديدة"
        icon="check-circle-outline"
        value={confirm}
        onChangeText={setConfirm}
        error={errors.confirm}
        autoComplete="new-password"
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
    </Popup>
  );
}
