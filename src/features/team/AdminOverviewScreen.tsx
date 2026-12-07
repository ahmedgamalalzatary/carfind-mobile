// The admin and their group (contract 11): who is signed in, the group, how many members, and
// what an admin may do.
import { useQuery } from '@tanstack/react-query';
import { ScrollView, View } from 'react-native';

import { api } from '@/api';
import { AppText, Badge, Card, Divider, ErrorState, Icon, IconTile, LoadingState, PersonHero, SectionHeader, type IconName } from '@/components/ui';
import { useMyGroup } from '@/features/auth/queries';
import { ROLE_LABELS } from '@/features/auth/types';
import { formatDate } from '@/lib/format';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { listMembers } from './api';
import { teamKeys } from './queries';

const POWERS: { icon: IconName; text: string }[] = [
  { icon: 'account-cog-outline', text: 'إدارة أعضاء مجموعتك: تعديل الاسم والبريد، والإزالة من المجموعة، وإعادة تعيين الجهاز.' },
  { icon: 'shield-key-outline', text: 'منح الأعضاء صلاحيات إدارة ملفات التشييك ورفع ملفات البيانات والفرز، وتحديد ملفات الفرز لكل عضو.' },
  { icon: 'database-outline', text: 'كل ملفات البيانات والتشييك في مجموعتك، والفرز عليها كلها.' },
  { icon: 'map-marker-account-outline', text: 'متابعة اللوحات المطابقة التي وجدها الفريق، وطلب مواقع الأعضاء لحظياً.' },
];

export function AdminOverviewScreen() {
  const { spacing } = useTheme();
  const user = useSession((s) => s.session?.user);
  const group = useMyGroup();
  const count = useQuery({ queryKey: [...teamKeys.all, 'count'], queryFn: async ({ signal }) => (await listMembers(api(), 1, '', signal, 1)).totalCount });

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <PersonHero name={user?.fullName ?? ''} email={user?.email} active>
        {user ? <Badge text={ROLE_LABELS[user.role]} tone="success" icon="shield-account-outline" /> : null}
        {user ? (
          <Badge text={user.subscriptionExpiresAt ? `الاشتراك حتى ${formatDate(user.subscriptionExpiresAt)}` : 'اشتراك غير محدود'} tone="warning" icon="calendar-clock" />
        ) : null}
      </PersonHero>
      {group.isPending || count.isPending ? (
        <LoadingState />
      ) : group.isError ? (
        <ErrorState message={group.error.message} onRetry={() => void group.refetch()} />
      ) : (
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Card style={{ flex: 1 }}>
            <Icon name="account-group" size={28} color="teal" />
            <AppText variant="title" weight="bold">
              {group.data?.groupName ?? 'لا تشرف على مجموعة'}
            </AppText>
            <AppText variant="caption" color="textMuted">
              المجموعة
            </AppText>
          </Card>
          <Card style={{ flex: 1 }}>
            <Icon name="account-multiple" size={28} color="primary" />
            <AppText variant="title" weight="bold">
              {count.isSuccess ? String(count.data) : '—'}
            </AppText>
            <AppText variant="caption" color="textMuted">
              عدد الأعضاء
            </AppText>
          </Card>
        </View>
      )}
      <Card>
        <SectionHeader title="صلاحيات المشرف" icon="shield-check" />
        <Divider />
        {POWERS.map((p) => (
          <View key={p.icon} style={{ flexDirection: 'row', gap: spacing.md }}>
            <IconTile name={p.icon} size={34} />
            <AppText variant="label" color="textMuted" style={{ flex: 1 }}>
              {p.text}
            </AppText>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}
