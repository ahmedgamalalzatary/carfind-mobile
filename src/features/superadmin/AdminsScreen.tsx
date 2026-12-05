// Admins (contract 13): search, list (group managed, record/check, subscription), create; a card
// opens the account sheet. There is no delete: the backend has no route for it.
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText, Badge, Button, Card, EmptyState, ErrorState, LoadingState, SearchBox, Sheet, ThemedRefreshControl } from '@/components/ui';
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
      <Button label="مشرف جديد" onPress={() => setCreating(true)} fullWidth />
      <SearchBox placeholder="بحث بالاسم أو البريد" onSearch={setSearch} />
      {body}
      {opened ? <AccountSheet key={opened.id} kind="admins" account={opened} onClose={() => setOpened(null)} /> : null}
      <Sheet visible={creating} title="مشرف جديد" onClose={() => setCreating(false)}>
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
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
          <AppText weight="bold">{a.fullName}</AppText>
          <Badge text={a.isActive ? 'نشط' : 'موقوف'} tone={a.isActive ? 'success' : 'danger'} />
        </View>
        <AppText color="textMuted">{a.email}</AppText>
        <AppText>{a.administeredGroupName ?? 'بلا مجموعة'}</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {a.canRecord ? <Badge text="التسجيل" tone="default" /> : null}
          {a.canCheck ? <Badge text="التشييك" tone="default" /> : null}
        </View>
        <AppText variant="caption" color="textMuted">
          {subscriptionText(a.subscriptionExpiresAt, new Date())}
        </AppText>
      </Card>
    </Pressable>
  );
}
