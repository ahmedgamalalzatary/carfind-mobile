// System & account (contract 13), in the first app's look: who is signed in, the counts of groups, admins and users,
// what needs a look, whether the server answers, a notification to everyone, and signing out.
import { Pressable, ScrollView, View } from 'react-native';

import { toApiError } from '@/api/errors';
import { AppText, Badge, Button, Card, IconTile, ListHeading, MetricStrip, OverviewTile, PersonHero, ThemedRefreshControl } from '@/components/ui';
import { useAccountPopup } from '@/features/account/popups';
import { ROLE_LABELS } from '@/features/auth/types';
import { useAskLogout } from '@/features/auth/useAskLogout';
import { formatNumber } from '@/lib/format';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { useAdmins, useGroups, useUsers } from './queries';
import { groupKpis, isExpired, userKpis } from './rules';

/** A count and how many of it are active, or what stands in for them until they are here. */
function counted(q: { data?: { isActive: boolean }[]; isError: boolean }, word: string) {
  if (!q.data) return { value: q.isError ? '—' : '…', about: q.isError ? 'تعذر التحميل' : 'جارٍ التحميل' };
  return { value: formatNumber(q.data.length), about: `${formatNumber(q.data.filter((r) => r.isActive).length)} ${word}` };
}

export function SystemScreen() {
  const { colors, spacing } = useTheme();
  const askLogout = useAskLogout();
  const user = useSession((s) => s.session?.user);
  const groups = useGroups();
  const admins = useAdmins();
  const users = useUsers();
  const queries = [groups, admins, users];
  const failed = queries.find((q) => q.isError);
  const pending = queries.some((q) => q.isPending);
  const refreshing = queries.some((q) => q.isRefetching);
  const refresh = () => queries.forEach((q) => void q.refetch());

  const link = failed
    ? toApiError(failed.error).kind === 'http'
      ? ({ value: 'متعثر', about: 'الخادم يرد بخطأ', icon: 'cloud-alert', color: 'warning' } as const)
      : ({ value: 'غير متصل', about: 'لا يصل رد من الخادم', icon: 'cloud-off-outline', color: 'danger' } as const)
    : pending
      ? ({ value: '…', about: 'جارٍ الاتصال', icon: 'cloud-sync-outline', color: 'textMuted' } as const)
      : ({ value: 'متصل', about: 'الخادم يستجيب', icon: 'cloud-check', color: 'primary' } as const);

  const now = new Date();
  const people = [...(admins.data ?? []), ...(users.data ?? [])];

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }} refreshControl={<ThemedRefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <PersonHero name={user?.fullName ?? ''} email={user?.email} icon="medal">
        {user ? <Badge text={`${ROLE_LABELS[user.role]} • صلاحيات كاملة`} tone="primary" /> : null}
      </PersonHero>

      <ListHeading title="مؤشرات النظام" trailing={<Button label="تحديث" icon="refresh" size="sm" variant="ghost" onPress={refresh} loading={refreshing} />} />
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <OverviewTile label="مجموعات العمل" icon="hub" color="teal" {...counted(groups, 'نشطة')} />
          <OverviewTile label="مشرفو المجموعات" icon="shield" color="primary" {...counted(admins, 'نشط')} />
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <OverviewTile label="الباحثون الميدانيون" icon="account-group" color="warning" {...counted(users, 'نشط')} />
          <OverviewTile label="الاتصال بالخادم" {...link} />
        </View>
      </View>
      {failed?.error ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="label" color="danger">
            {failed.error.message}
          </AppText>
          <Button label="إعادة المحاولة" icon="refresh" size="sm" variant="secondary" onPress={refresh} />
        </View>
      ) : null}

      {groups.data && admins.data && users.data ? (
        <View style={{ gap: spacing.sm }}>
          <ListHeading title="تحتاج إلى متابعة" />
          <MetricStrip
            items={[
              { label: 'بلا مشرف', value: groupKpis(groups.data).noAdmin, tone: 'teal' },
              { label: 'بلا مجموعة', value: userKpis(users.data, now).noGroup, tone: 'warning' },
              { label: 'اشتراك منتهٍ', value: people.filter((p) => isExpired(p.subscriptionExpiresAt, now)).length, tone: 'danger' },
              { label: 'حسابات معطلة', value: people.filter((p) => !p.isActive).length, tone: 'danger' },
            ]}
          />
        </View>
      ) : null}

      <Pressable accessibilityRole="button" accessibilityLabel="إرسال إشعار عام للجميع" onPress={() => useAccountPopup.getState().show('broadcast')} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderColor: `${colors.primary}59` }}>
          <IconTile name="bullhorn" size={50} />
          <View style={{ flex: 1 }}>
            <AppText weight="bold">إرسال إشعار عام للجميع</AppText>
            <AppText variant="caption" color="textMuted">
              رسالة فورية إلى هاتف كل من فعّل الإشعارات
            </AppText>
          </View>
          <Badge text="إرسال" tone="primary" />
        </Card>
      </Pressable>

      <Button label="تسجيل الخروج من الحساب" icon="logout" variant="dangerOutline" onPress={askLogout} fullWidth style={{ backgroundColor: colors.dangerSoft }} />
    </ScrollView>
  );
}
