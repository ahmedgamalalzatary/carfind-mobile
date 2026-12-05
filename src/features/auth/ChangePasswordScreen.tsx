// Change password (contract 3): current, new, confirm. The backend asks for at least 8 characters and
// a new password different from the current one.
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Button, Card, Screen, TextField, useToast } from '@/components/ui';
import { useTheme } from '@/theme';

import { changePassword } from './api';

export const MIN_PASSWORD = 8;

type Errors = { current?: string; next?: string; confirm?: string };

function validate(current: string, next: string, confirm: string): Errors {
  const errors: Errors = {};
  if (!current) errors.current = 'أدخل كلمة المرور الحالية.';
  if (next.length < MIN_PASSWORD) errors.next = `${MIN_PASSWORD} أحرف على الأقل.`;
  else if (current && next === current) errors.next = 'اختر كلمة مرور مختلفة عن الحالية.';
  if (confirm !== next) errors.confirm = 'كلمتا المرور غير متطابقتين.';
  return errors;
}

function messageFor(error: unknown): string {
  const apiError = toApiError(error);
  if (apiError.status === 400 && /الحالي/.test(apiError.serverMessage ?? '')) return 'كلمة المرور الحالية غير صحيحة.';
  return apiError.message;
}

export function ChangePasswordScreen({ onDone }: { onDone: () => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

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
      toast.show('تم تغيير كلمة المرور.', 'success');
      onDone();
    } catch (error) {
      setProblem(messageFor(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ gap: spacing.xs }}>
        <AppText variant="headline" weight="bold" accessibilityRole="header">
          تغيير كلمة المرور
        </AppText>
        <AppText color="textMuted">{`كلمة المرور الجديدة ${MIN_PASSWORD} أحرف على الأقل.`}</AppText>
      </View>

      {problem ? (
        <Card tone="danger" accessibilityRole="alert">
          <AppText>{problem}</AppText>
        </Card>
      ) : null}

      <TextField
        label="كلمة المرور الحالية"
        value={current}
        onChangeText={setCurrent}
        error={errors.current}
        secure
        ltr
        autoCapitalize="none"
        autoComplete="current-password"
        editable={!busy}
      />
      <TextField
        label="كلمة المرور الجديدة"
        value={next}
        onChangeText={setNext}
        error={errors.next}
        secure
        ltr
        autoCapitalize="none"
        autoComplete="new-password"
        editable={!busy}
      />
      <TextField
        label="تأكيد كلمة المرور الجديدة"
        value={confirm}
        onChangeText={setConfirm}
        error={errors.confirm}
        secure
        ltr
        autoCapitalize="none"
        autoComplete="new-password"
        editable={!busy}
      />

      <Button label="حفظ كلمة المرور" onPress={() => void submit()} loading={busy} fullWidth />
    </Screen>
  );
}
