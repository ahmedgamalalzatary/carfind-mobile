// The profile as far as phase 2 goes: who is signed in, group, subscription, the five permissions with
// what each allows, change password and logout. Phase 14 completes it (contract 12).
import { router } from 'expo-router';
import { View } from 'react-native';

import { AppText, Button, Card, ErrorState, LoadingState, Screen, useConfirm } from '@/components/ui';
import { logout } from '@/features/auth/logout';
import { useMyGroup, useMyPermissions } from '@/features/auth/queries';
import { ROLE_LABELS } from '@/features/auth/types';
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
        <AppText color="textMuted">{user ? ROLE_LABELS[user.role] : ''}</AppText>
        {group.isPending ? null : group.isError ? (
          <AppText color="danger">{group.error.message}</AppText>
        ) : (
          <AppText>{group.data?.groupName ?? 'لست في مجموعة بعد'}</AppText>
        )}
      </Card>

      <Card>
        <AppText variant="title" weight="bold">
          الاشتراك
        </AppText>
        <SubscriptionSummary />
      </Card>

      <Card>
        <AppText variant="title" weight="bold">
          الصلاحيات
        </AppText>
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

      <Button label="تغيير كلمة المرور" variant="secondary" onPress={onChangePassword} fullWidth />
      <Button label="تسجيل الخروج" variant="danger" onPress={askLogout} fullWidth />
    </Screen>
  );
}
