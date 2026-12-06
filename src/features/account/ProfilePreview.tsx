// The profile (contract 12): who is signed in (name, email, role, group), the subscription and time
// left, the five permissions with what each allows, the wanted plates of the current live session,
// change password and logout.
import { router } from 'expo-router';
import { View } from 'react-native';

import { AppText, Button, Card, ErrorState, LoadingState, Screen, SectionHeader, useConfirm } from '@/components/ui';
import { logout } from '@/features/auth/logout';
import { useMyGroup, useMyPermissions } from '@/features/auth/queries';
import { ROLE_LABELS } from '@/features/auth/types';
import { useLiveStore } from '@/features/live/store';
import { formatDateTime } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { PERMISSION_INFO, PERMISSION_ORDER } from './permissions';
import { SubscriptionSummary } from './SubscriptionBanner';

export const SHELL_EDGES = ['bottom', 'left', 'right'] as const;

export function ProfilePreview({ onChangePassword = () => router.push('/change-password') }: { onChangePassword?: () => void }) {
  const { spacing } = useTheme();
  const confirm = useConfirm();
  const user = useSession((s) => s.session?.user);
  const permissions = useMyPermissions();
  const group = useMyGroup();
  const plates = useLiveStore((s) => s.plates);
  const wanted = plates.filter((p) => p.isMatched);

  const askLogout = () => {
    void confirm({ title: 'تسجيل الخروج؟', message: 'ستحتاج إلى البريد الإلكتروني وكلمة المرور للدخول مرة أخرى.', confirmLabel: 'خروج' }).then(
      (yes) => {
        if (yes) void logout();
      },
    );
  };

  return (
    <Screen edges={[...SHELL_EDGES]}>
      <Card>
        <AppText variant="title" weight="bold">
          {user?.fullName ?? ''}
        </AppText>
        {user?.email ? <AppText>{user.email}</AppText> : null}
        <AppText color="textMuted">{user ? ROLE_LABELS[user.role] : ''}</AppText>
        {group.isPending ? null : group.isError ? (
          <AppText color="danger">{group.error.message}</AppText>
        ) : (
          <AppText>{group.data?.groupName ?? 'لست في مجموعة بعد'}</AppText>
        )}
      </Card>

      <Card>
        <SectionHeader title="الاشتراك" icon="calendar-clock" tone="warning" />
        <SubscriptionSummary />
      </Card>

      <Card>
        <SectionHeader title="الصلاحيات" icon="shield-check-outline" tone="info" />
        {permissions.isPending ? (
          <LoadingState />
        ) : permissions.isError ? (
          <ErrorState message={permissions.error.message} onRetry={() => void permissions.refetch()} />
        ) : (
          <View style={{ gap: spacing.sm }}>
            {PERMISSION_ORDER.map((key) => (
              <View key={key}>
                <AppText weight="bold">{`${PERMISSION_INFO[key].label}: ${permissions.data[key] ? 'مفعّلة' : 'غير مفعّلة'}`}</AppText>
                <AppText variant="label" color="textMuted">
                  {PERMISSION_INFO[key].explains}
                </AppText>
              </View>
            ))}
          </View>
        )}
      </Card>

      <Card>
        <SectionHeader title="مطابقاتي في جلسة التشييك الحالية" icon="alert-decagram-outline" tone="danger" />
        {wanted.length ? (
          wanted.map((p) => (
            <View key={p.id}>
              <AppText weight="bold" color="danger">
                {formatPlate(p.normalizedPlate)}
              </AppText>
              <AppText variant="label" color="textMuted">
                {[p.bankName, p.vehicleType, formatDateTime(p.checkedAt)].filter(Boolean).join(' • ')}
              </AppText>
            </View>
          ))
        ) : (
          <AppText color="textMuted">لا توجد لوحات مطلوبة في الجلسة الحالية.</AppText>
        )}
      </Card>

      <Button label="تغيير كلمة المرور" variant="secondary" onPress={onChangePassword} fullWidth />
      <Button label="تسجيل الخروج" variant="danger" onPress={askLogout} fullWidth />
    </Screen>
  );
}
