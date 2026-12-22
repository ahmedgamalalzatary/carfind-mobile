// Admins (contract 13), in the first app's look: search, create; a card shows the group led, record/check and the
// subscription, has every action on it, and opens the account.
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ActionBar, AppText, Avatar, Badge, Button, Card, Divider, EmptyState, ErrorState, LoadingState, SearchBox, ThemedRefreshControl } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { AccountSheet, CreateAccountSheet, type AccountView } from './AccountSheets';
import { useAdmins } from './queries';
import { filterAdmins, subscriptionState, type AdminRow } from './rules';
import { useSuperActions } from './useSuperActions';

export function AdminsScreen() {
  const { spacing } = useTheme();
  const admins = useAdmins();
  const [search, setSearch] = useState('');
  const [opened, setOpened] = useState<{ admin: AdminRow; view: AccountView } | null>(null);
  const [creating, setCreating] = useState(false);

  let body;
  if (admins.isPending) body = <LoadingState label="جارٍ تحميل المشرفين" />;
  else if (admins.isError) body = <ErrorState message={admins.error.message} onRetry={() => void admins.refetch()} />;
  else {
    const shown = filterAdmins(admins.data, search);
    body = shown.length ? (
      <>
        <AppText variant="caption" color="textMuted">
          {search ? `${formatNumber(shown.length)} من ${formatNumber(admins.data.length)} مشرف` : `${formatNumber(shown.length)} مشرف`}
        </AppText>
        {shown.map((a) => (
          <AdminCard key={a.id} admin={a} onView={(view) => setOpened({ admin: a, view })} />
        ))}
      </>
    ) : (
      <EmptyState icon="shield-outline" title={search ? 'لا يوجد مشرف يطابق البحث' : 'لا يوجد مشرفون بعد'} hint={search ? 'جرّب اسماً أو بريداً آخر.' : 'اضغط «مشرف جديد» للبدء.'} />
    );
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<ThemedRefreshControl refreshing={admins.isRefetching} onRefresh={() => void admins.refetch()} />}
      >
        <Button label="مشرف جديد" icon="account-plus" onPress={() => setCreating(true)} fullWidth />
        <SearchBox placeholder="بحث بالاسم أو البريد أو المجموعة" onSearch={setSearch} delayMs={150} />
        {body}
      </ScrollView>
      {opened ? <AccountSheet key={`${opened.admin.id}-${opened.view}`} kind="admins" account={opened.admin} startAt={opened.view} onClose={() => setOpened(null)} /> : null}
      {creating ? <CreateAccountSheet kind="admins" onClose={() => setCreating(false)} /> : null}
    </>
  );
}

const SUBSCRIPTION_TONES = { unlimited: 'success', active: 'default', endingSoon: 'warning', expired: 'danger' } as const;

function AdminCard({ admin: a, onView }: { admin: AdminRow; onView: (view: AccountView) => void }) {
  const { colors, spacing } = useTheme();
  const actions = useSuperActions();
  const isMe = useSession((s) => s.session?.user.id === a.id);
  const subscription = subscriptionState(a.subscriptionExpiresAt, new Date());
  const feature = (label: string, on: boolean) => (
    <View accessible accessibilityLabel={`${label}: ${on ? 'مفعّل' : 'غير مفعّل'}`}>
      <Badge text={label} tone={on ? 'primary' : 'default'} icon={on ? 'check-circle' : 'close-circle-outline'} />
    </View>
  );
  return (
    <Card style={{ borderColor: `${a.isActive ? colors.primary : colors.danger}40` }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`المشرف ${a.fullName}`} onPress={() => onView('details')} style={({ pressed }) => ({ gap: spacing.md, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar active={a.isActive} size={46} icon="shield" />
          <View style={{ flex: 1, gap: spacing.xxs }}>
            <AppText weight="bold" numberOfLines={1} style={{ textDecorationLine: a.isActive ? 'none' : 'line-through' }}>
              {a.fullName}
            </AppText>
            <AppText variant="caption" color="textMuted" numberOfLines={1} style={{ writingDirection: 'ltr', textAlign: 'right' }}>
              {a.email}
            </AppText>
          </View>
          <View style={{ alignItems: 'flex-end', gap: spacing.xs }}>
            <Badge text={a.isActive ? 'نشط' : 'معطل'} tone={a.isActive ? 'primary' : 'danger'} />
            <Badge text={subscription.text} tone={SUBSCRIPTION_TONES[subscription.kind]} icon="timer-sand" />
          </View>
        </View>
        <Divider />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 }}>
          <Badge text={a.administeredGroupId ? `يدير: ${a.administeredGroupName}` : 'لم تُعيّن مجموعة بعد'} tone={a.administeredGroupId ? 'teal' : 'warning'} icon={a.administeredGroupId ? 'hub' : 'alert-outline'} />
          {feature('التسجيل', a.canRecord)}
          {feature('التشييك', a.canCheck)}
        </View>
      </Pressable>
      <ActionBar
        actions={[
          { label: 'الملفات', accessibilityLabel: `ملفات واستهلاك ${a.fullName}`, icon: 'chart-box-outline', tone: 'teal', onPress: () => onView('files') },
          { label: 'الاشتراك', accessibilityLabel: `اشتراك ${a.fullName}`, icon: 'timer-sand', tone: subscription.kind === 'expired' ? 'danger' : 'primary', onPress: () => onView('subscription') },
          { label: 'تعديل', accessibilityLabel: `تعديل ${a.fullName}`, icon: 'playlist-edit', tone: 'info', onPress: () => onView('edit') },
          {
            label: a.isActive ? 'تعطيل' : 'تنشيط',
            accessibilityLabel: `${a.isActive ? 'تعطيل' : 'تنشيط'} ${a.fullName}`,
            icon: a.isActive ? 'toggle-switch' : 'toggle-switch-off-outline',
            tone: a.isActive ? 'primary' : 'neutral',
            onPress: () => void actions.toggleAccount('admins', a),
          },
          // The server does neither while the admin leads a group.
          !a.administeredGroupId && !isMe && { label: 'لمستخدم', accessibilityLabel: `تحويل ${a.fullName} إلى مستخدم`, icon: 'account-convert', tone: 'warning', onPress: () => onView('demote') },
          !a.administeredGroupId && !isMe && { label: 'حذف', accessibilityLabel: `حذف ${a.fullName}`, icon: 'trash-can-outline', tone: 'danger', onPress: () => void actions.deleteAccount('admins', a) },
        ]}
      />
    </Card>
  );
}
