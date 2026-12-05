// Users (contract 13): counts, filters (all / active / disabled / without group / expired), by
// group, search (name, email, group), create; a card opens the account sheet.
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText, Badge, Button, Card, Choices, EmptyState, ErrorState, LoadingState, PaginationBar, SearchBox, Sheet, ThemedRefreshControl } from '@/components/ui';
import { PERMISSION_INFO } from '@/features/account/permissions';
import { useTheme } from '@/theme';

import { AccountForm, AccountSheet } from './AccountSheets';
import { LookupPanel } from './panels';
import { useUsers } from './queries';
import { filterUsers, isExpired, subscriptionText, USER_FILTERS, userKpis, type Lookup, type UserFilter, type UserRow } from './rules';

const PAGE_SIZE = 20;

export function UsersScreen() {
  const { spacing } = useTheme();
  const users = useUsers();
  const [filter, setFilter] = useState<UserFilter>('all');
  const [group, setGroup] = useState<Lookup | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState<UserRow | null>(null);
  const [sheet, setSheet] = useState<'create' | 'group' | null>(null);
  const now = new Date();

  let body;
  if (users.isPending) body = <LoadingState />;
  else if (users.isError) body = <ErrorState message={users.error.message} onRetry={() => void users.refetch()} />;
  else {
    const k = userKpis(users.data, now);
    const shown = filterUsers(users.data, { filter, groupId: group?.id ?? null, search }, now);
    const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
    const current = Math.min(page, pages);
    body = (
      <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          <Badge text={`الكل: ${k.total}`} tone="default" />
          <Badge text={`نشط: ${k.active}`} tone="success" />
          <Badge text={`موقوف: ${k.disabled}`} tone="danger" />
          <Badge text={`بدون مجموعة: ${k.noGroup}`} tone="warning" />
          <Badge text={`اشتراك منتهٍ: ${k.expired}`} tone="warning" />
        </View>
        <Choices
          role="tab"
          options={USER_FILTERS}
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setPage(1);
          }}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
          <Button label={group ? `المجموعة: ${group.name}` : 'كل المجموعات'} size="sm" variant="secondary" onPress={() => setSheet('group')} />
          {group ? <Button label="كل المجموعات" size="sm" variant="ghost" onPress={() => setGroup(null)} /> : null}
        </View>
        {shown.length ? (
          shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((u) => <UserCard key={u.id} user={u} now={now} onPress={() => setOpened(u)} />)
        ) : (
          <EmptyState title="لا يوجد مستخدمون" hint="غيّر الفلتر أو كلمة البحث." />
        )}
        <PaginationBar page={current} totalPages={pages} totalCount={shown.length} onChange={setPage} />
      </>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<ThemedRefreshControl refreshing={users.isRefetching} onRefresh={() => void users.refetch()} />}
    >
      <Button label="مستخدم جديد" onPress={() => setSheet('create')} fullWidth />
      <SearchBox
        placeholder="بحث بالاسم أو البريد أو المجموعة"
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
      />
      {body}
      {opened ? <AccountSheet key={opened.id} kind="users" account={opened} onClose={() => setOpened(null)} /> : null}
      <Sheet visible={sheet !== null} title={sheet === 'create' ? 'مستخدم جديد' : 'اختيار مجموعة'} onClose={() => setSheet(null)}>
        {sheet === 'create' ? (
          <AccountForm kind="users" onDone={() => setSheet(null)} />
        ) : (
          <LookupPanel
            kind="groups"
            onCancel={() => setSheet(null)}
            onPick={(g) => {
              setGroup(g);
              setPage(1);
              setSheet(null);
            }}
          />
        )}
      </Sheet>
    </ScrollView>
  );
}

function UserCard({ user: u, now, onPress }: { user: UserRow; now: Date; onPress: () => void }) {
  const { spacing } = useTheme();
  const granted = (Object.keys(u.permissions) as (keyof UserRow['permissions'])[]).filter((k) => u.permissions[k]);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`المستخدم ${u.fullName}`} onPress={onPress}>
      <Card tone={isExpired(u.subscriptionExpiresAt, now) ? 'warning' : 'default'}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
          <AppText weight="bold">{u.fullName}</AppText>
          <Badge text={u.isActive ? 'نشط' : 'موقوف'} tone={u.isActive ? 'success' : 'danger'} />
        </View>
        <AppText color="textMuted">{u.email}</AppText>
        <AppText>{u.groupName ?? 'بدون مجموعة'}</AppText>
        {granted.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {granted.map((k) => (
              <Badge key={k} text={PERMISSION_INFO[k].label} tone="default" />
            ))}
          </View>
        ) : null}
        <AppText variant="caption" color="textMuted">
          {subscriptionText(u.subscriptionExpiresAt, now)}
        </AppText>
      </Card>
    </Pressable>
  );
}
