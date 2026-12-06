// The admin and their group (contract 11): who is signed in, the group, how many members, and
// what an admin may do.
import { useQuery } from '@tanstack/react-query';
import { ScrollView } from 'react-native';

import { api } from '@/api';
import { AppText, Card, ErrorState, Field, LoadingState, SectionHeader } from '@/components/ui';
import { useMyGroup } from '@/features/auth/queries';
import { ROLE_LABELS } from '@/features/auth/types';
import { formatDate } from '@/lib/format';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { listMembers } from './api';
import { teamKeys } from './queries';

const POWERS = [
  'إدارة أعضاء مجموعتك: تعديل الاسم والبريد، والإزالة من المجموعة، وإعادة تعيين الجهاز.',
  'منح الأعضاء صلاحيات إدارة ملفات التشييك ورفع ملفات البيانات والفرز، وتحديد ملفات الفرز لكل عضو.',
  'كل ملفات البيانات والتشييك في مجموعتك، والفرز عليها كلها.',
  'متابعة اللوحات المطابقة التي وجدها الفريق، وطلب مواقع الأعضاء لحظياً.',
];

export function AdminOverviewScreen() {
  const { spacing } = useTheme();
  const user = useSession((s) => s.session?.user);
  const group = useMyGroup();
  const count = useQuery({ queryKey: [...teamKeys.all, 'count'], queryFn: async ({ signal }) => (await listMembers(api(), 1, '', signal, 1)).totalCount });

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <Card>
        <SectionHeader title="حسابك" icon="account-outline" tone="primary" />
        <Field label="الاسم" value={user?.fullName} />
        <Field label="الدور" value={user ? ROLE_LABELS[user.role] : null} />
        <Field label="الاشتراك" value={user ? (user.subscriptionExpiresAt ? `حتى ${formatDate(user.subscriptionExpiresAt)}` : 'غير محدود') : null} />
      </Card>
      <Card>
        <SectionHeader title="المجموعة" icon="account-group-outline" tone="teal" />
        {group.isPending || count.isPending ? (
          <LoadingState />
        ) : group.isError ? (
          <ErrorState message={group.error.message} onRetry={() => void group.refetch()} />
        ) : (
          <>
            <Field label="الاسم" value={group.data?.groupName ?? 'لا تشرف على مجموعة'} />
            <Field label="عدد الأعضاء" value={count.isSuccess ? String(count.data) : '—'} />
          </>
        )}
      </Card>
      <Card>
        <SectionHeader title="صلاحيات المشرف" icon="shield-account-outline" tone="info" />
        {POWERS.map((p) => (
          <AppText key={p}>{`• ${p}`}</AppText>
        ))}
      </Card>
    </ScrollView>
  );
}
