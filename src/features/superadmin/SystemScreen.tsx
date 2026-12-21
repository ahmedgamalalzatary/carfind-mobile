// System & account (contract 13): counts of groups, admins and users, your account, refresh and
// logout.
import { ScrollView } from 'react-native';

import { Button, ErrorState, Field, LoadingState } from '@/components/ui';
import { ROLE_LABELS } from '@/features/auth/types';
import { useAskLogout } from '@/features/auth/useAskLogout';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { Section } from './panels';
import { useAdmins, useGroups, useUsers } from './queries';

const ofTotal = (rows: { isActive: boolean }[], word: string) => `${rows.filter((r) => r.isActive).length} ${word} من ${rows.length}`;

export function SystemScreen() {
  const { spacing } = useTheme();
  const askLogout = useAskLogout();
  const user = useSession((s) => s.session?.user);
  const groups = useGroups();
  const admins = useAdmins();
  const users = useUsers();
  const queries = [groups, admins, users];
  const failed = queries.find((q) => q.isError);

  const refresh = () => queries.forEach((q) => void q.refetch());

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <Section title="أرقام النظام" icon="chart-box-outline" tone="info">
        {failed?.error ? (
          <ErrorState message={failed.error.message} onRetry={refresh} />
        ) : groups.data && admins.data && users.data ? (
          <>
            <Field label="المجموعات" value={ofTotal(groups.data, 'نشطة')} />
            <Field label="المشرفون" value={ofTotal(admins.data, 'نشط')} />
            <Field label="المستخدمون" value={ofTotal(users.data, 'نشط')} />
          </>
        ) : (
          <LoadingState />
        )}
        <Button label="تحديث" icon="refresh" variant="secondary" onPress={refresh} loading={queries.some((q) => q.isFetching)} />
      </Section>
      <Section title="حسابك" icon="shield-account-outline">
        <Field label="الاسم" value={user?.fullName} />
        <Field label="الدور" value={user ? ROLE_LABELS[user.role] : null} />
      </Section>
      <Button label="تسجيل الخروج" icon="logout" variant="danger" onPress={askLogout} fullWidth />
    </ScrollView>
  );
}
