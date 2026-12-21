// Login (contract 3), in the first app's look: email + password, plus this phone's id and name. Wrong
// credentials, a disabled account and an account bound to another phone each get their own message; the
// last opens a help dialog that copies a ready request for the admin.
import * as Clipboard from 'expo-clipboard';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, View, type TextInputInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api';
import { AppText, Button, Card, CheckMark, Dialog, Icon, TextField, useToast } from '@/components/ui';
import { ThemePill } from '@/features/settings/ThemePill';
import { tick } from '@/lib/haptics';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme';

import { loginRequest } from './api';
import { Brand } from './Brand';
import { deviceIdentity } from './device';
import { describeAuthError, deviceResetRequest } from './errors';
import { SavedAccountsRow } from './SavedAccountsRow';
import { ROLE_LABELS } from './types';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldErrors = { email?: string; password?: string };

function validate(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!email.trim()) errors.email = 'يرجى إدخال البريد الإلكتروني';
  else if (!EMAIL.test(email.trim())) errors.email = 'البريد الإلكتروني غير صحيح';
  if (!password) errors.password = 'يرجى إدخال كلمة المرور';
  return errors;
}

export function LoginScreen() {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const notice = useSession((s) => s.notice);
  const signIn = useSession((s) => s.signIn);
  const rememberedEmail = useSettings((s) => s.rememberedEmail);
  const savedAccounts = useSettings((s) => s.savedAccounts);
  const rememberAccount = useSettings((s) => s.rememberAccount);
  const forgetAccount = useSettings((s) => s.forgetAccount);

  const [email, setEmail] = useState(rememberedEmail ?? '');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [deviceHelpFor, setDeviceHelpFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const passwordRef = useRef<TextInputInstance>(null);

  const submit = async () => {
    if (busyRef.current) return;
    const errors = validate(email, password);
    setFieldErrors(errors);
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
      if (remember) rememberAccount({ email, name: session.user.fullName });
      else forgetAccount(email);
      await signIn(session);
      toast.show(`مرحباً بك يا ${session.user.fullName} (${ROLE_LABELS[session.user.role]})`, 'success', 'تم تسجيل الدخول بنجاح');
    } catch (error) {
      const described = describeAuthError(error);
      if (described.kind === 'deviceBound') setDeviceHelpFor(email.trim());
      else toast.show(described.message, 'error', 'تعذر تسجيل الدخول');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const copyRequest = async () => {
    if (!deviceHelpFor) return;
    await Clipboard.setStringAsync(deviceResetRequest(deviceHelpFor));
    setDeviceHelpFor(null);
    toast.show('يمكنك إرسال الرسالة الآن للمسؤول عبر واتساب.', 'success', 'تم نسخ الرسالة');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={{ alignItems: 'flex-end', paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
          <ThemePill />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.lg, gap: spacing.lg }}
        >
          <View style={{ paddingBottom: spacing.md }}>
            <Brand />
          </View>

          {notice ? (
            <Card
              tone="danger"
              accessibilityLiveRegion="polite"
              accessibilityRole="alert"
              style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.dangerSoft }}
            >
              <Icon name="alert-circle-outline" color="danger" size={22} />
              <AppText variant="label" weight="semibold" style={{ flex: 1 }}>
                {notice}
              </AppText>
            </Card>
          ) : null}

          <SavedAccountsRow
            accounts={savedAccounts}
            current={email}
            disabled={busy}
            onPick={(account) => {
              setEmail(account.email);
              setPassword('');
              setFieldErrors({});
              // The password is never kept, so it is the one thing left to type.
              passwordRef.current?.focus();
            }}
            onForget={(account) => forgetAccount(account.email)}
          />

          <TextField
            label="البريد الإلكتروني"
            icon="email-outline"
            placeholder="user@carfind.com"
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
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
            editable={!busy}
          />
          <TextField
            ref={passwordRef}
            label="كلمة المرور"
            icon="lock-outline"
            placeholder="••••••••"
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

          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel="تذكر الحساب لتسجيل الدخول السريع لاحقاً"
            accessibilityHint="يحفظ الاسم والبريد الإلكتروني فقط على هذا الهاتف، دون كلمة المرور"
            accessibilityState={{ checked: remember, disabled: busy }}
            disabled={busy}
            onPress={() => {
              tick.selection();
              setRemember((on) => !on);
            }}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
          >
            <CheckMark checked={remember} />
            <AppText variant="label" color="textMuted" style={{ flex: 1 }}>
              تذكر الحساب لتسجيل الدخول السريع لاحقاً
            </AppText>
          </Pressable>

          <Button label="دخول النظام" onPress={() => void submit()} loading={busy} fullWidth style={{ marginTop: spacing.sm, minHeight: 56 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      <Dialog
        visible={deviceHelpFor !== null}
        title="الحساب مربوط بجهاز آخر"
        icon="cellphone-lock"
        tone="warning"
        confirmLabel="نسخ رسالة للمسؤول"
        confirmIcon="content-copy"
        cancelLabel="إغلاق"
        onConfirm={() => void copyRequest()}
        onCancel={() => setDeviceHelpFor(null)}
      >
        <AppText variant="label" weight="bold">
          هذا الحساب مسجل ومربوط بجهاز آخر بالفعل.
        </AppText>
        <AppText variant="label" color="textMuted">
          إذا غيّرت هاتفك أو أعدت تثبيت التطبيق، فتواصل مع مشرف المجموعة أو المشرف العام لفك ارتباط جهازك القديم، ثم سجّل الدخول من هذا الجهاز ليُربط به تلقائياً.
        </AppText>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            padding: spacing.md,
            borderRadius: radius.sm + 2,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.inset,
          }}
        >
          <Icon name="information-outline" size={18} color="warning" />
          <AppText variant="label" weight="semibold" style={{ flex: 1 }}>
            {`الحساب: ${deviceHelpFor ?? ''}`}
          </AppText>
        </View>
      </Dialog>
    </SafeAreaView>
  );
}
