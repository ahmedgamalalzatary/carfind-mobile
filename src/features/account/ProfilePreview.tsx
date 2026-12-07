// The profile (contract 12): who is signed in (name, email, role, group), the subscription and time
// left, the five permissions with what each allows, the wanted plates of the current live session,
// change password and logout.
import { router } from 'expo-router';
import { View } from 'react-native';

import { AppText, Badge, Button, Card, ErrorState, LoadingState, PersonHero, PlateTag, Screen, SectionHeader, useConfirm } from '@/components/ui';
import { logout } from '@/features/auth/logout';
import { useMyGroup, useMyPermissions } from '@/features/auth/queries';
import { ROLE_LABELS } from '@/features/auth/types';
import { useLiveStore } from '@/features/live/store';
import { formatDateTime } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { PermissionCard } from './PermissionCard';
import { PERMISSION_ORDER } from './permissions';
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
      <PersonHero name={user?.fullName ?? ''} email={user?.email} active>
        {user ? <Badge text={ROLE_LABELS[user.role]} tone="success" icon="shield-account-outline" /> : null}
        {group.isPending ? null : group.isError ? (
          <AppText variant="caption" color="danger">
            {group.error.message}
          </AppText>
        ) : (
          <Badge text={group.data?.groupName ?? 'لست في مجموعة بعد'} tone={group.data ? 'info' : 'warning'} icon="account-group-outline" />
        )}
      </PersonHero>

      <Card>
        <SectionHeader title="الاشتراك" icon="calendar-clock" tone="warning" />
        <SubscriptionSummary />
      </Card>

      <Card>
        <SectionHeader
          title="الصلاحيات"
          subtitle="ما يسمح به حسابك"
          icon="shield-check-outline"
          trailing={
            permissions.data ? <Badge text={`${PERMISSION_ORDER.filter((k) => permissions.data[k]).length} من ${PERMISSION_ORDER.length} مفعّلة`} tone="success" /> : null
          }
        />
        {permissions.isPending ? (
          <LoadingState />
        ) : permissions.isError ? (
          <ErrorState message={permissions.error.message} onRetry={() => void permissions.refetch()} />
        ) : (
          <View style={{ gap: spacing.sm }}>
            {PERMISSION_ORDER.map((key) => (
              <PermissionCard key={key} permission={key} on={permissions.data[key]} />
            ))}
          </View>
        )}
      </Card>

      <Card>
        <SectionHeader title="مطابقاتي في جلسة التشييك الحالية" icon="alert-decagram-outline" tone="danger" />
        {wanted.length ? (
          wanted.map((p) => (
            <View key={p.id} style={{ gap: spacing.xs }}>
              <PlateTag plate={formatPlate(p.normalizedPlate)} tone="danger" />
              <AppText variant="label" color="textMuted">
                {[p.bankName, p.vehicleType, formatDateTime(p.checkedAt)].filter(Boolean).join(' • ')}
              </AppText>
            </View>
          ))
        ) : (
          <AppText color="textMuted">لا توجد لوحات مطلوبة في الجلسة الحالية.</AppText>
        )}
      </Card>

      <Button label="تغيير كلمة المرور" icon="lock-reset" variant="secondary" onPress={onChangePassword} fullWidth />
      <Button label="تسجيل الخروج" icon="logout" variant="danger" onPress={askLogout} fullWidth />
    </Screen>
  );
}
