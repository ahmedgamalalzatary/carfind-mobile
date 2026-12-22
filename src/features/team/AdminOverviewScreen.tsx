// The admin and their group (contract 11), in the first app's look: who is signed in and the group they lead,
// how many members, whether the server answers, what an admin may do, and signing out.
import { useQuery } from '@tanstack/react-query';
import { ScrollView, View } from 'react-native';

import { api } from '@/api';
import { AppText, Badge, Button, Card, Icon, IconTile, PersonHero, ThemedRefreshControl, type IconName } from '@/components/ui';
import { CardHead } from '@/features/account/CardHead';
import { useMyGroup } from '@/features/auth/queries';
import { ROLE_LABELS } from '@/features/auth/types';
import { useAskLogout } from '@/features/auth/useAskLogout';
import { formatDate, formatNumber } from '@/lib/format';
import { useSession } from '@/stores/session';
import { useTheme, type ColorTokens } from '@/theme';

import { listMembers } from './api';
import { teamKeys } from './queries';

const POWERS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'badge-account-horizontal', title: 'إدارة الباحثين الميدانيين', text: 'تعديل البيانات والصلاحيات وملفات الفرز، وإعادة تعيين الجهاز، والإزالة من المجموعة.' },
  { icon: 'layers', title: 'ملفات البيانات والتشييك', text: 'رفع ملفات المجموعة وإدارتها، والفرز عليها كلها.' },
  { icon: 'text-box-check', title: 'متابعة الرصد', text: 'اللوحات المطابقة التي وجدها الفريق، ومواقع الأعضاء عند الطلب.' },
  { icon: 'microphone', title: 'العمل الميداني', text: 'التسجيل الصوتي والتشييك المباشر والخرائط، مثل أي باحث.' },
];

export function AdminOverviewScreen() {
  const { colors, spacing } = useTheme();
  const askLogout = useAskLogout();
  const user = useSession((s) => s.session?.user);
  const group = useMyGroup();
  const count = useQuery({ queryKey: [...teamKeys.all, 'count'], queryFn: async ({ signal }) => (await listMembers(api(), 1, '', signal, 1)).totalCount });
  const link: { text: string; icon: IconName; color: keyof ColorTokens } = group.isError
    ? { text: 'غير متصل', icon: 'cloud-off-outline', color: 'danger' }
    : group.isPending
      ? { text: '…', icon: 'cloud-sync-outline', color: 'textMuted' }
      : { text: 'متصل', icon: 'cloud-check', color: 'primary' };
  const refresh = () => {
    void group.refetch();
    void count.refetch();
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
      refreshControl={<ThemedRefreshControl refreshing={group.isRefetching || count.isRefetching} onRefresh={refresh} />}
    >
      <PersonHero name={user?.fullName ?? ''} email={user?.email} active icon="shield">
        {user ? <Badge text={group.data ? `${ROLE_LABELS[user.role]}: ${group.data.groupName}` : ROLE_LABELS[user.role]} tone="primary" /> : null}
        {group.isSuccess && !group.data ? <Badge text="لا تشرف على مجموعة" tone="warning" /> : null}
        {user ? <Badge text={user.subscriptionExpiresAt ? `الاشتراك حتى ${formatDate(user.subscriptionExpiresAt)}` : 'اشتراك غير محدود'} tone="info" /> : null}
      </PersonHero>

      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Tile icon="account-group" color="teal" value={count.isSuccess ? formatNumber(count.data) : count.isError ? '—' : '…'} label="الباحثون في المجموعة" />
        <Tile icon={link.icon} color={link.color} value={link.text} label="الاتصال بالخادم" />
      </View>
      {group.isError || count.isError ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="label" color="danger">
            {(group.error ?? count.error)?.message}
          </AppText>
          <Button label="إعادة المحاولة" icon="refresh" size="sm" variant="secondary" onPress={refresh} />
        </View>
      ) : null}

      <Card>
        <CardHead mark={<Icon name="shield-check" size={22} color="primary" />} title="نطاق صلاحياتك في المجموعة" />
        {POWERS.map((p) => (
          <View key={p.icon} style={{ flexDirection: 'row', gap: spacing.md }}>
            <IconTile name={p.icon} size={32} />
            <View style={{ flex: 1 }}>
              <AppText variant="label" weight="bold">
                {p.title}
              </AppText>
              <AppText variant="caption" color="textMuted">
                {p.text}
              </AppText>
            </View>
          </View>
        ))}
      </Card>

      <Button label="تسجيل الخروج من الحساب" icon="logout" variant="dangerOutline" onPress={askLogout} fullWidth style={{ backgroundColor: colors.dangerSoft }} />
    </ScrollView>
  );
}

function Tile({ icon, color, value, label }: { icon: IconName; color: keyof ColorTokens; value: string; label: string }) {
  const { spacing } = useTheme();
  return (
    <Card style={{ flex: 1, gap: spacing.xs }}>
      <Icon name={icon} size={26} color={color} />
      <AppText variant="headline" weight="bold">
        {value}
      </AppText>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
    </Card>
  );
}
