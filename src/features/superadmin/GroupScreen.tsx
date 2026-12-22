// One group's page (contract 13), in the first app's look: its state, counts and limit, who leads it, and its
// members with a search and every action on their card.
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ActionBar, AppText, Avatar, Badge, Button, Card, Divider, EmptyState, ErrorState, Icon, IconTile, LoadingState, Paged, SearchBox, StatTile, ThemedRefreshControl } from '@/components/ui';
import { MEMBER_PERMISSIONS, PERMISSION_SHORT } from '@/features/team/rules';
import { formatDate, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { AccountSheet, type AccountView } from './AccountSheets';
import { GroupSheet, type GroupView } from './GroupSheets';
import { useGroupMembers, useGroups } from './queries';
import type { GroupRow, UserRow } from './rules';
import { useSuperActions } from './useSuperActions';

/** Short lists need no search. */
const SEARCH_FROM = 4;

export function GroupScreen({ id }: { id: string }) {
  const { spacing } = useTheme();
  const groups = useGroups();
  const members = useGroupMembers(id);
  const group = groups.data?.find((g) => g.id === id);

  if (groups.isPending) return <LoadingState label="جارٍ تحميل المجموعة" />;
  if (groups.isError) return <ErrorState message={groups.error.message} onRetry={() => void groups.refetch()} />;
  if (!group) return <EmptyState icon="account-group-outline" title="هذه المجموعة لم تعد موجودة" action={{ label: 'رجوع', onPress: () => router.back() }} />;

  const refresh = () => {
    void groups.refetch();
    void members.refetch();
  };
  return (
    <>
      <Stack.Screen options={{ title: group.name }} />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<ThemedRefreshControl refreshing={groups.isRefetching || members.isRefetching} onRefresh={refresh} />}
      >
        <GroupPage group={group} members={members} />
      </ScrollView>
    </>
  );
}

function GroupPage({ group: g, members }: { group: GroupRow; members: ReturnType<typeof useGroupMembers> }) {
  const { colors, spacing } = useTheme();
  const actions = useSuperActions();
  const [popup, setPopup] = useState<{ view: GroupView; member?: string } | null>(null);
  const [account, setAccount] = useState<{ user: UserRow; view: AccountView } | null>(null);
  const [search, setSearch] = useState('');

  const all = members.data ?? [];
  const term = search.trim().toLowerCase();
  const shown = term ? all.filter((m) => m.fullName.toLowerCase().includes(term) || m.email.toLowerCase().includes(term)) : all;

  return (
    <>
      <Card style={{ borderColor: `${g.isActive ? colors.teal : colors.danger}80` }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <IconTile name="hub" tone={g.isActive ? 'teal' : 'danger'} size={52} round />
          <AppText variant="title" weight="bold" style={{ flex: 1 }}>
            {g.name}
          </AppText>
          <Badge text={g.isActive ? 'مجموعة نشطة' : 'مجموعة معطلة'} tone={g.isActive ? 'primary' : 'danger'} />
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <StatTile slim label="الباحثون" value={members.data?.length ?? g.membersCount} icon="account-multiple" tone="teal" />
          <StatTile slim label="حد الصفوف" value={g.maxDataFileRows ?? 'بلا حد'} icon="database" tone="info" />
        </View>
        <AppText variant="caption" color="textMuted">
          {`أُنشئت ${formatDate(g.createdAt)}`}
        </AppText>
        <ActionBar
          actions={[
            { label: 'الملفات', accessibilityLabel: 'ملفات واستهلاك المجموعة', icon: 'chart-box-outline', tone: 'teal', onPress: () => setPopup({ view: 'files' }) },
            { label: 'حد الصفوف', accessibilityLabel: 'حد صفوف البيانات', icon: 'tune', tone: 'info', onPress: () => setPopup({ view: 'limit' }) },
            { label: 'تعديل', accessibilityLabel: 'تعديل المجموعة', icon: 'playlist-edit', tone: 'info', onPress: () => setPopup({ view: 'edit' }) },
            {
              label: g.isActive ? 'تعطيل' : 'تنشيط',
              accessibilityLabel: g.isActive ? 'تعطيل المجموعة' : 'تنشيط المجموعة',
              icon: g.isActive ? 'toggle-switch' : 'toggle-switch-off-outline',
              tone: g.isActive ? 'primary' : 'neutral',
              onPress: () => void actions.toggleGroup(g),
            },
            { label: 'حذف', accessibilityLabel: 'حذف المجموعة', icon: 'trash-can-outline', tone: 'danger', onPress: () => void actions.deleteGroup(g, () => router.back()) },
          ]}
        />
      </Card>

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <IconTile name={g.adminId ? 'shield' : 'alert-outline'} tone={g.adminId ? 'primary' : 'warning'} size={42} round />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" color="textMuted">
              المشرف المسؤول عن المجموعة:
            </AppText>
            <AppText weight="bold" color={g.adminId ? 'text' : 'warning'}>
              {g.adminId ? g.adminName : 'لم يُعيّن مشرف بعد'}
            </AppText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {all.length ? <Button label="نقل الإشراف لعضو" icon="swap-horizontal" size="sm" variant="secondary" onPress={() => setPopup({ view: 'transfer' })} /> : null}
          <Button label={g.adminId ? 'تعيين مشرف آخر' : 'تعيين مشرف'} icon="shield-account-outline" size="sm" variant="secondary" onPress={() => setPopup({ view: 'admin' })} />
        </View>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
        <Icon name="account-multiple" size={22} color="teal" />
        <AppText weight="bold" accessibilityRole="header" style={{ flexGrow: 1 }}>
          {`أعضاء المجموعة (${formatNumber(members.data?.length ?? g.membersCount)})`}
        </AppText>
        <Button label="إضافة باحث" icon="account-plus" size="sm" variant="teal" onPress={() => setPopup({ view: 'add' })} />
      </View>
      {all.length >= SEARCH_FROM ? <SearchBox placeholder="بحث في الأعضاء بالاسم أو البريد" onSearch={setSearch} delayMs={0} /> : null}
      {members.isPending ? (
        <LoadingState label="جارٍ تحميل الأعضاء" />
      ) : members.isError ? (
        <ErrorState message={members.error.message} onRetry={() => void members.refetch()} />
      ) : shown.length ? (
        <Paged
          key={term}
          items={shown}
          itemLabel="باحث"
          render={(m) => <MemberCard key={m.id} member={m} groupName={g.name} onView={(view) => setAccount({ user: m, view })} onLead={() => setPopup({ view: 'transfer', member: m.id })} />}
        />
      ) : (
        <EmptyState icon="account-multiple-outline" title={term ? 'لا يوجد عضو يطابق البحث' : 'لا يوجد باحثون في هذه المجموعة'} hint={term ? undefined : 'أضف باحثاً مسجلاً أو أنشئ حساباً جديداً.'} />
      )}

      {popup ? <GroupSheet group={g} startAt={popup.view} member={popup.member} onClose={() => setPopup(null)} /> : null}
      {account ? <AccountSheet kind="users" account={account.user} startAt={account.view} onClose={() => setAccount(null)} /> : null}
    </>
  );
}

function MemberCard({ member: m, groupName, onView, onLead }: { member: UserRow; groupName: string; onView: (view: AccountView) => void; onLead: () => void }) {
  const { colors, spacing } = useTheme();
  const actions = useSuperActions();
  return (
    <Card style={{ borderColor: `${m.isActive ? colors.primary : colors.danger}40` }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`المستخدم ${m.fullName}`} onPress={() => onView('details')} style={({ pressed }) => ({ gap: spacing.md, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar active={m.isActive} size={44} />
          <View style={{ flex: 1 }}>
            <AppText weight="bold" numberOfLines={1}>
              {m.fullName}
            </AppText>
            <AppText variant="caption" color="textMuted" numberOfLines={1} style={{ writingDirection: 'ltr', textAlign: 'right' }}>
              {m.email}
            </AppText>
          </View>
          <Badge text={m.isActive ? 'نشط' : 'معطل'} tone={m.isActive ? 'primary' : 'danger'} />
        </View>
        <Divider />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 }}>
          {MEMBER_PERMISSIONS.map((k) => (
            <View key={k} accessible accessibilityLabel={`${PERMISSION_SHORT[k]}: ${m.permissions[k] ? 'مفعّلة' : 'غير مفعّلة'}`}>
              <Badge text={PERMISSION_SHORT[k]} tone={m.permissions[k] ? 'primary' : 'default'} icon={m.permissions[k] ? 'check-circle' : 'close-circle-outline'} />
            </View>
          ))}
        </View>
      </Pressable>
      <ActionBar
        actions={[
          m.isActive ? { label: 'جعله مشرفاً', accessibilityLabel: `نقل الإشراف إلى ${m.fullName}`, icon: 'swap-horizontal', tone: 'teal', onPress: onLead } : null,
          {
            label: m.isActive ? 'تعطيل' : 'تنشيط',
            accessibilityLabel: `${m.isActive ? 'تعطيل' : 'تنشيط'} ${m.fullName}`,
            icon: m.isActive ? 'toggle-switch' : 'toggle-switch-off-outline',
            tone: m.isActive ? 'primary' : 'neutral',
            onPress: () => void actions.toggleAccount('users', m),
          },
          { label: 'تعديل', accessibilityLabel: `تعديل ${m.fullName}`, icon: 'playlist-edit', tone: 'info', onPress: () => onView('edit') },
          { label: 'إزالة', accessibilityLabel: `إزالة ${m.fullName}`, icon: 'account-remove', tone: 'danger', onPress: () => void actions.leaveGroup(m, groupName) },
        ]}
      />
    </Card>
  );
}
