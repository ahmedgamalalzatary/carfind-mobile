// Admins (contract 13): search, list (group managed, record/check, subscription), create; a card
// opens the account sheet. There is no delete: the backend has no route for it.
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText, Avatar, Badge, Button, Card, Divider, EmptyState, ErrorState, InfoChips, LoadingState, SearchBox, Sheet, ThemedRefreshControl } from '@/components/ui';
import { useTheme } from '@/theme';

import { AccountForm, AccountSheet } from './AccountSheets';
import { useAdmins } from './queries';
import { filterAdmins, subscriptionText, type AdminRow } from './rules';

export function AdminsScreen() {
  const { spacing } = useTheme();
  const admins = useAdmins();
  const [search, setSearch] = useState('');
  const [opened, setOpened] = useState<AdminRow | null>(null);
  const [creating, setCreating] = useState(false);

  let body;
  if (admins.isPending) body = <LoadingState />;
  else if (admins.isError) body = <ErrorState message={admins.error.message} onRetry={() => void admins.refetch()} />;
  else {
    const shown = filterAdmins(admins.data, search);
    body = shown.length ? (
      shown.map((a) => <AdminCard key={a.id} admin={a} onPress={() => setOpened(a)} />)
    ) : (
      <EmptyState title="لا يوجد مشرفون" hint={search ? 'غيّر كلمة البحث.' : 'أنشئ أول مشرف.'} />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<ThemedRefreshControl refreshing={admins.isRefetching} onRefresh={() => void admins.refetch()} />}
    >
      <Button label="مشرف جديد" icon="account-tie" onPress={() => setCreating(true)} fullWidth />
      <SearchBox placeholder="بحث بالاسم أو البريد" onSearch={setSearch} />
      {body}
      {opened ? <AccountSheet key={opened.id} kind="admins" account={opened} onClose={() => setOpened(null)} /> : null}
      <Sheet visible={creating} title="مشرف جديد" icon="account-tie" onClose={() => setCreating(false)}>
        <AccountForm kind="admins" onDone={() => setCreating(false)} />
      </Sheet>
    </ScrollView>
  );
}

function AdminCard({ admin: a, onPress }: { admin: AdminRow; onPress: () => void }) {
  const { spacing } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`المشرف ${a.fullName}`} onPress={onPress}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar active={a.isActive} />
          <View style={{ flex: 1, gap: spacing.xxs }}>
            <AppText weight="bold" numberOfLines={1}>
              {a.fullName}
            </AppText>
            <AppText variant="caption" color="textMuted" numberOfLines={1} style={{ writingDirection: 'ltr', textAlign: 'right' }}>
              {a.email}
            </AppText>
          </View>
          <Badge text={a.isActive ? 'نشط' : 'موقوف'} tone={a.isActive ? 'success' : 'danger'} />
        </View>
        <Divider />
        <Badge text={a.administeredGroupName ?? 'بلا مجموعة'} tone={a.administeredGroupName ? 'teal' : 'warning'} icon="account-group-outline" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {a.canRecord ? <Badge text="التسجيل" tone="success" icon="check-circle" /> : null}
          {a.canCheck ? <Badge text="التشييك" tone="success" icon="check-circle" /> : null}
        </View>
        <InfoChips items={[{ icon: 'calendar-clock', text: subscriptionText(a.subscriptionExpiresAt, new Date()), tone: 'warning' }]} />
      </Card>
    </Pressable>
  );
}
