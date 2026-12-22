// Users (contract 13), in the first app's look: counters that filter (all / active / disabled / without group /
// expired), by group, search (name, email, group), create; a card has every action on it and opens the account.
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ActionBar, AppText, Badge, Button, Card, Divider, EmptyState, ErrorState, FilterChips, Icon, LoadingState, PaginationBar, SearchBox, ThemedRefreshControl } from '@/components/ui';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { AccountHead, AllowedBadge } from './AccountHead';
import { AccountSheet, CreateAccountSheet, type AccountView } from './AccountSheets';
import { KpiTiles } from './KpiTiles';
import { useUsers } from './queries';
import { filterUsers, isExpired, rowLimitText, userGroups, userKpis, type UserFilter, type UserRow } from './rules';
import { useSuperActions } from './useSuperActions';

const PAGE_SIZE = 20;
const EVERY_GROUP = '';

export function UsersScreen() {
  const { spacing } = useTheme();
  const users = useUsers();
  const [filter, setFilter] = useState<UserFilter>('all');
  const [picked, setPicked] = useState(EVERY_GROUP);
  const [search, setSearch] = useState('');
  /** A new number empties the search box, which keeps its own text. */
  const [round, setRound] = useState(0);
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState<{ user: UserRow; view: AccountView } | null>(null);
  const [creating, setCreating] = useState(false);

  let body;
  if (users.isPending) body = <LoadingState label="جارٍ تحميل الباحثين" />;
  else if (users.isError) body = <ErrorState message={users.error.message} onRetry={() => void users.refetch()} />;
  else {
    const now = new Date();
    const k = userKpis(users.data, now);
    const groups = userGroups(users.data);
    // The last one may have left the group since it was picked.
    const group = groups.some((g) => g.id === picked) ? picked : EVERY_GROUP;
    const shown = filterUsers(users.data, { filter, groupId: group || null, search }, now);
    const narrowed = filter !== 'all' || group !== EVERY_GROUP || search !== '';
    const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
    const current = Math.min(page, pages);
    body = (
      <>
        <KpiTiles<UserFilter>
          items={[
            { value: 'all', label: 'الإجمالي', about: 'مسجلون بالنظام', count: k.total, icon: 'account-multiple', tone: 'teal' },
            { value: 'active', label: 'النشطون', about: 'حسابات مفعلة', count: k.active, icon: 'check-circle-outline', tone: 'success' },
            { value: 'disabled', label: 'المعطلون', about: 'موقوفون مؤقتاً', count: k.disabled, icon: 'pause-circle-outline', tone: 'danger' },
            { value: 'noGroup', label: 'بدون مجموعة', about: k.noGroup ? 'بحاجة لمجموعة' : 'الكل في مجموعات', count: k.noGroup, icon: 'alert-outline', tone: 'warning' },
            { value: 'expired', label: 'اشتراك منتهٍ', about: k.expired ? 'بحاجة لتمديد' : 'كل الاشتراكات سارية', count: k.expired, icon: 'timer-sand', tone: 'danger' },
          ]}
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setPage(1);
          }}
        />
        {groups.length ? (
          <FilterChips
            role="radio"
            tone="teal"
            options={[{ value: EVERY_GROUP, label: 'جميع المجموعات' }, ...groups.map((g) => ({ value: g.id, label: g.name, count: g.count }))]}
            value={group}
            onChange={(v) => {
              setPicked(v);
              setPage(1);
            }}
          />
        ) : null}
        {narrowed && shown.length ? (
          <AppText variant="caption" color="textMuted">
            {`${formatNumber(shown.length)} من ${formatNumber(k.total)} باحث`}
          </AppText>
        ) : null}
        {shown.length ? (
          shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((u) => <UserCard key={u.id} user={u} onView={(view) => setOpened({ user: u, view })} />)
        ) : (
          <EmptyState
            icon="account-multiple-outline"
            title={narrowed ? 'لا يوجد باحثون يطابقون البحث' : 'لا يوجد مستخدمون مسجلون حالياً'}
            hint={narrowed ? 'جرّب اسماً آخر أو اعرض الكل.' : 'اضغط «مستخدم جديد» للبدء.'}
            action={
              narrowed
                ? {
                    label: 'عرض كل الباحثين',
                    onPress: () => {
                      setFilter('all');
                      setPicked(EVERY_GROUP);
                      setSearch('');
                      setRound((n) => n + 1);
                      setPage(1);
                    },
                  }
                : undefined
            }
          />
        )}
        <PaginationBar page={current} totalPages={pages} totalCount={shown.length} onChange={setPage} />
      </>
    );
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<ThemedRefreshControl refreshing={users.isRefetching} onRefresh={() => void users.refetch()} />}
      >
        <Button label="مستخدم جديد" icon="account-plus" variant="teal" onPress={() => setCreating(true)} fullWidth />
        <SearchBox
          key={round}
          placeholder="بحث بالاسم أو البريد أو المجموعة"
          onSearch={(v) => {
            setSearch(v);
            setPage(1);
          }}
          delayMs={150}
        />
        {body}
      </ScrollView>
      {opened ? <AccountSheet key={`${opened.user.id}-${opened.view}`} kind="users" account={opened.user} startAt={opened.view} onClose={() => setOpened(null)} /> : null}
      {creating ? <CreateAccountSheet kind="users" onClose={() => setCreating(false)} /> : null}
    </>
  );
}

function UserCard({ user: u, onView }: { user: UserRow; onView: (view: AccountView) => void }) {
  const { colors, radius, spacing } = useTheme();
  const actions = useSuperActions();
  return (
    <Card style={{ borderColor: `${u.isActive ? colors.teal : colors.danger}59` }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`المستخدم ${u.fullName}`} onPress={() => onView('details')} style={({ pressed }) => ({ gap: spacing.md, opacity: pressed ? 0.7 : 1 })}>
        <AccountHead account={u} icon="account" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 }}>
          <AllowedBadge label="فرز ومطابقة" on={u.permissions.canSort} />
          <AllowedBadge label="ملفات التشييك" on={u.permissions.canManageCheckFiles} />
          <AllowedBadge label="ملفات البيانات" on={u.permissions.canUploadDataFiles} />
          <AllowedBadge label="التسجيل" on={u.canRecord} />
          <AllowedBadge label="التشييك" on={u.canCheck} />
          {u.groupId ? null : <Badge text={`الصفوف: ${rowLimitText(u.maxDataFileRows)}`} tone="info" icon="database" />}
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingStart: spacing.sm + 2, borderRadius: radius.sm, backgroundColor: colors.inset }}>
        <Icon name={u.groupId ? 'office-building' : 'alert-outline'} size={18} color={u.groupId ? 'teal' : 'warning'} />
        <AppText variant="label" weight="semibold" color={u.groupId ? 'text' : 'warning'} numberOfLines={2} style={{ flex: 1 }}>
          {u.groupId ? `المجموعة: ${u.groupName}` : 'غير منضم لمجموعة عمل'}
        </AppText>
        <Button label={u.groupId ? 'نقل' : 'تعيين مجموعة'} accessibilityLabel={u.groupId ? `نقل ${u.fullName} إلى مجموعة` : `تعيين مجموعة ${u.fullName}`} size="sm" variant="ghost" onPress={() => onView('group')} />
      </View>
      <Divider />
      <AppText variant="caption" color="textMuted">
        {`تاريخ الإنشاء: ${formatDateTime(u.createdAt)}`}
      </AppText>
      <ActionBar
        actions={[
          { label: 'الملفات', accessibilityLabel: `ملفات واستهلاك ${u.fullName}`, icon: 'chart-box-outline', tone: 'teal', onPress: () => onView('files') },
          { label: 'الاشتراك', accessibilityLabel: `اشتراك ${u.fullName}`, icon: 'timer-sand', tone: isExpired(u.subscriptionExpiresAt, new Date()) ? 'danger' : 'primary', onPress: () => onView('subscription') },
          { label: 'تعديل', accessibilityLabel: `تعديل ${u.fullName}`, icon: 'playlist-edit', tone: 'info', onPress: () => onView('edit') },
          {
            label: u.isActive ? 'تعطيل' : 'تنشيط',
            accessibilityLabel: `${u.isActive ? 'تعطيل' : 'تنشيط'} ${u.fullName}`,
            icon: u.isActive ? 'toggle-switch' : 'toggle-switch-off-outline',
            tone: u.isActive ? 'primary' : 'neutral',
            onPress: () => void actions.toggleAccount('users', u),
          },
          // In a group, the rows count on the group, and the server promotes nobody.
          !u.groupId && { label: 'حد الصفوف', accessibilityLabel: `حد صفوف ${u.fullName}`, icon: 'database-cog-outline', tone: 'info', onPress: () => onView('limit') },
          !u.groupId && { label: 'لمشرف', accessibilityLabel: `ترقية ${u.fullName} إلى مشرف`, icon: 'shield-crown', tone: 'violet', onPress: () => void actions.promote(u) },
          { label: 'حذف', accessibilityLabel: `حذف ${u.fullName}`, icon: 'trash-can-outline', tone: 'danger', onPress: () => void actions.deleteAccount('users', u) },
        ]}
      />
    </Card>
  );
}
