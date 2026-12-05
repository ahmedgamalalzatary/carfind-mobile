// Phase 1 stand-in for the three homes (user shell, admin and super-admin dashboards). It proves
// the session works: who is signed in, their group and permissions, change password and logout.
// Phase 2 replaces it with the real shells.
import { View } from 'react-native';

import { AppText, Button, Card, ErrorState, LoadingState, Screen, useConfirm } from '@/components/ui';
import { logout } from '@/features/auth/logout';
import { useMyGroup, useMyPermissions } from '@/features/auth/queries';
import { ROLE_LABELS, type Permissions } from '@/features/auth/types';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

const PERMISSION_LABELS: { key: keyof Omit<Permissions, 'role' | 'sortableDataFileIds'>; label: string }[] = [
  { key: 'canSort', label: 'الفرز' },
  { key: 'canRecord', label: 'التسجيل' },
  { key: 'canCheck', label: 'التشييك' },
  { key: 'canManageCheckFiles', label: 'إدارة ملفات التشييك' },
  { key: 'canUploadDataFiles', label: 'رفع ملفات البيانات' },
];

export function HomePlaceholder({ title, onChangePassword }: { title: string; onChangePassword: () => void }) {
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
    <Screen>
      <AppText variant="headline" weight="bold" accessibilityRole="header">
        {title}
      </AppText>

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
          الصلاحيات
        </AppText>
        {permissions.isPending ? (
          <LoadingState />
        ) : permissions.isError ? (
          <ErrorState message={permissions.error.message} onRetry={() => void permissions.refetch()} />
        ) : (
          <View style={{ gap: spacing.xs }}>
            {PERMISSION_LABELS.map(({ key, label }) => (
              <AppText key={key}>{`${label}: ${permissions.data[key] ? 'مفعّلة' : 'غير مفعّلة'}`}</AppText>
            ))}
          </View>
        )}
      </Card>

      <AppText color="textMuted">باقي الشاشات تأتي في المراحل القادمة.</AppText>

      <Button label="تغيير كلمة المرور" variant="secondary" onPress={onChangePassword} fullWidth />
      <Button label="تسجيل الخروج" variant="danger" onPress={askLogout} fullWidth />
    </Screen>
  );
}
