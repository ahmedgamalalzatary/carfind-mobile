// Login (contract 3): email + password, plus this phone's id and name. Wrong credentials, a
// disabled account and an account bound to another phone each get their own message; the last opens
// a help dialog that copies a ready request for the admin.
import * as Clipboard from 'expo-clipboard';
import { useRef, useState } from 'react';
import { Switch, View } from 'react-native';

import { api } from '@/api';
import { AppText, Button, Card, Dialog, Icon, Screen, TextField, useToast } from '@/components/ui';
import { ThemePill } from '@/features/settings/ThemePill';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme';

import { loginRequest } from './api';
import { Brand } from './Brand';
import { deviceIdentity } from './device';
import { describeAuthError, deviceResetRequest } from './errors';
import { ROLE_LABELS } from './types';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldErrors = { email?: string; password?: string };

function validate(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!email.trim()) errors.email = 'أدخل البريد الإلكتروني.';
  else if (!EMAIL.test(email.trim())) errors.email = 'البريد الإلكتروني غير صحيح.';
  if (!password) errors.password = 'أدخل كلمة المرور.';
  return errors;
}

export function LoginScreen() {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const notice = useSession((s) => s.notice);
  const signIn = useSession((s) => s.signIn);
  const rememberedEmail = useSettings((s) => s.rememberedEmail);
  const setRememberedEmail = useSettings((s) => s.setRememberedEmail);

  const [email, setEmail] = useState(rememberedEmail ?? '');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [deviceHelpFor, setDeviceHelpFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const submit = async () => {
    if (busyRef.current) return;
    const errors = validate(email, password);
    setFieldErrors(errors);
    setProblem(null);
    if (errors.email || errors.password) return;

    busyRef.current = true;
    setBusy(true);
    try {
      const device = await deviceIdentity();
      const session = await loginRequest(api(), {
        email,
        password,
        deviceId: device.id,
        deviceName: device.name,
      });
      setRememberedEmail(remember ? email.trim() : null);
      await signIn(session);
      toast.show(`مرحباً بك يا ${session.user.fullName} (${ROLE_LABELS[session.user.role]})`, 'success');
    } catch (error) {
      const described = describeAuthError(error);
      if (described.kind === 'deviceBound') setDeviceHelpFor(email.trim());
      else setProblem(described.message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const copyRequest = async () => {
    if (!deviceHelpFor) return;
    await Clipboard.setStringAsync(deviceResetRequest(deviceHelpFor));
    setDeviceHelpFor(null);
    toast.show('تم نسخ الرسالة. أرسلها للمشرف.', 'success');
  };

  const message = problem ?? notice;

  return (
    <Screen>
      <View style={{ alignItems: 'flex-end' }}>
        <ThemePill />
      </View>
      <View style={{ paddingTop: spacing.lg, paddingBottom: spacing.md }}>
        <Brand />
      </View>

      {message ? (
        <Card tone="danger" accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.dangerSoft }}>
          <Icon name="alert-circle-outline" color="danger" size={22} />
          <AppText variant="label" weight="semibold" style={{ flex: 1 }}>
            {message}
          </AppText>
        </Card>
      ) : null}

      <TextField
        label="البريد الإلكتروني"
        icon="email-outline"
        value={email}
        onChangeText={setEmail}
        error={fieldErrors.email}
        ltr
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        textContentType="username"
        returnKeyType="next"
        editable={!busy}
      />
      <TextField
        label="كلمة المرور"
        icon="lock-outline"
        value={password}
        onChangeText={setPassword}
        error={fieldErrors.password}
        secure
        ltr
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        editable={!busy}
      />

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <AppText weight="semibold">تذكرني</AppText>
          <AppText variant="caption" color="textMuted">
            يحفظ البريد الإلكتروني فقط على هذا الهاتف
          </AppText>
        </View>
        <Switch
          accessibilityLabel="تذكرني"
          accessibilityHint="يحفظ البريد الإلكتروني فقط على هذا الهاتف"
          value={remember}
          onValueChange={setRemember}
          trackColor={{ true: colors.primarySoft, false: colors.border }}
          thumbColor={remember ? colors.primary : colors.textSubtle}
          ios_backgroundColor={colors.border}
        />
      </View>

      <Button label="تسجيل الدخول" icon="login" onPress={() => void submit()} loading={busy} fullWidth style={{ marginTop: spacing.sm }} />

      <Dialog
        visible={deviceHelpFor !== null}
        title="الحساب مرتبط بهاتف آخر"
        message="هذا الحساب مسجّل على هاتف آخر. لتدخل من هذا الهاتف، يجب أن يعيد المشرف أو المشرف العام تعيين الجهاز من حسابه، ثم تسجّل الدخول من جديد."
        confirmLabel="نسخ رسالة للمشرف"
        cancelLabel="إغلاق"
        onConfirm={() => void copyRequest()}
        onCancel={() => setDeviceHelpFor(null)}
      />
    </Screen>
  );
}
