// Groups (contract 13), in the first app's look: counters that filter (all / active / disabled / without admin),
// search by name or admin, create; a card has every action on it and opens the group's page.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ActionBar, AppText, Badge, Button, Card, Divider, EmptyState, ErrorState, Icon, InfoChips, LoadingState, Paged, SearchBox, ThemedRefreshControl } from '@/components/ui';
import { formatDateTime, formatNumber } from '@/lib/format';
import { toneColors, useTheme } from '@/theme';

import { CreateGroupSheet, GroupSheet, type GroupView } from './GroupSheets';
import { KpiTiles } from './KpiTiles';
import { useGroups } from './queries';
import { filterGroups, groupKpis, rowLimitText, type GroupFilter, type GroupRow } from './rules';
import { useSuperActions } from './useSuperActions';

export function GroupsScreen() {
  const { spacing } = useTheme();
  const groups = useGroups();
  const [filter, setFilter] = useState<GroupFilter>('all');
  const [search, setSearch] = useState('');
  /** A new number empties the search box, which keeps its own text. */
  const [round, setRound] = useState(0);
  const [opened, setOpened] = useState<{ group: GroupRow; view: GroupView } | null>(null);
  const [creating, setCreating] = useState(false);

  let body;
  if (groups.isPending) body = <LoadingState label="جارٍ تحميل المجموعات" />;
  else if (groups.isError) body = <ErrorState message={groups.error.message} onRetry={() => void groups.refetch()} />;
  else {
    const k = groupKpis(groups.data);
    const shown = filterGroups(groups.data, filter, search);
    const narrowed = filter !== 'all' || search !== '';
    body = (
      <>
        <KpiTiles<GroupFilter>
          items={[
            { value: 'all', label: 'الإجمالي', about: `${formatNumber(k.members)} باحث`, count: k.total, icon: 'hub', tone: 'teal' },
            { value: 'active', label: 'النشطة', about: 'تعمل الآن', count: k.active, icon: 'check-circle-outline', tone: 'success' },
            { value: 'disabled', label: 'المعطلة', about: 'موقوفة مؤقتاً', count: k.disabled, icon: 'pause-circle-outline', tone: 'danger' },
            { value: 'noAdmin', label: 'بدون مشرف', about: k.noAdmin ? 'بحاجة لمشرف' : 'لكل مجموعة مشرف', count: k.noAdmin, icon: 'alert-outline', tone: 'warning' },
          ]}
          value={filter}
          onChange={setFilter}
        />
        {shown.length ? (
          <Paged key={`${filter}|${search}`} items={shown} itemLabel="مجموعة" render={(g) => <GroupCard key={g.id} group={g} onView={(view) => setOpened({ group: g, view })} />} />
        ) : (
          <EmptyState
            icon="account-group-outline"
            title={narrowed ? 'لا توجد مجموعات تطابق البحث' : 'لا توجد مجموعات بعد'}
            hint={narrowed ? 'جرّب اسماً آخر أو اعرض الكل.' : 'اضغط «مجموعة جديدة» للبدء.'}
            action={
              narrowed
                ? {
                    label: 'عرض كل المجموعات',
                    onPress: () => {
                      setFilter('all');
                      setSearch('');
                      setRound((n) => n + 1);
                    },
                  }
                : undefined
            }
          />
        )}
      </>
    );
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<ThemedRefreshControl refreshing={groups.isRefetching} onRefresh={() => void groups.refetch()} />}
      >
        <Button label="مجموعة جديدة" icon="account-multiple-plus" variant="teal" onPress={() => setCreating(true)} fullWidth />
        <SearchBox key={round} placeholder="بحث باسم المجموعة أو المشرف" onSearch={setSearch} delayMs={150} />
        {body}
      </ScrollView>
      {opened ? <GroupSheet key={`${opened.group.id}-${opened.view}`} group={opened.group} startAt={opened.view} onClose={() => setOpened(null)} /> : null}
      {creating ? <CreateGroupSheet onClose={() => setCreating(false)} /> : null}
    </>
  );
}

function GroupCard({ group: g, onView }: { group: GroupRow; onView: (view: GroupView) => void }) {
  const { colors, radius, spacing } = useTheme();
  const actions = useSuperActions();
  const { strong, soft } = toneColors(colors, g.isActive ? 'teal' : 'neutral');
  return (
    <Card style={{ borderColor: `${g.isActive ? colors.teal : colors.danger}66` }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`المجموعة ${g.name}`}
        onPress={() => router.push({ pathname: '/group-details', params: { id: g.id } })}
        style={({ pressed }) => ({ gap: spacing.md, opacity: pressed ? 0.7 : 1 })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: soft }}>
            <Icon name="account-group" size={26} color={g.isActive ? 'teal' : 'textMuted'} />
          </View>
          <AppText weight="bold" style={{ flex: 1, textDecorationLine: g.isActive ? 'none' : 'line-through', textDecorationColor: strong }}>
            {g.name}
          </AppText>
          <Badge text={g.isActive ? 'نشطة' : 'معطلة'} tone={g.isActive ? 'primary' : 'danger'} />
          <Icon name="chevron-left" color="textSubtle" />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm + 2, borderRadius: radius.sm, backgroundColor: colors.inset }}>
          <Icon name={g.adminId ? 'shield' : 'alert-outline'} size={18} color={g.adminId ? 'teal' : 'warning'} />
          <AppText variant="label" weight="semibold" color={g.adminId ? 'text' : 'warning'} style={{ flex: 1 }}>
            {g.adminId ? `المشرف المسؤول: ${g.adminName}` : 'لم يُعيّن مشرف لهذه المجموعة بعد'}
          </AppText>
        </View>
        <InfoChips
          items={[
            { icon: 'account-multiple', text: `${formatNumber(g.membersCount)} باحث`, tone: 'teal' },
            { icon: 'database', text: `الصفوف: ${rowLimitText(g.maxDataFileRows)}`, tone: 'info' },
            { icon: 'calendar', text: formatDateTime(g.createdAt), tone: 'neutral' },
          ]}
        />
      </Pressable>
      <Divider />
      <ActionBar
        actions={[
          { label: 'الملفات', accessibilityLabel: `ملفات واستهلاك ${g.name}`, icon: 'chart-box-outline', tone: 'teal', onPress: () => onView('files') },
          g.membersCount > 0
            ? { label: 'نقل الإشراف', accessibilityLabel: `نقل إشراف ${g.name}`, icon: 'swap-horizontal', tone: 'teal', onPress: () => onView('transfer') }
            : { label: g.adminId ? 'تغيير المشرف' : 'تعيين مشرف', accessibilityLabel: `تعيين مشرف ${g.name}`, icon: 'shield-account-outline', tone: 'teal', onPress: () => onView('admin') },
          {
            label: g.isActive ? 'تعطيل' : 'تنشيط',
            accessibilityLabel: `${g.isActive ? 'تعطيل' : 'تنشيط'} ${g.name}`,
            icon: g.isActive ? 'toggle-switch' : 'toggle-switch-off-outline',
            tone: g.isActive ? 'primary' : 'neutral',
            onPress: () => void actions.toggleGroup(g),
          },
          { label: 'تعديل', accessibilityLabel: `تعديل ${g.name}`, icon: 'playlist-edit', tone: 'info', onPress: () => onView('edit') },
          { label: 'حذف', accessibilityLabel: `حذف ${g.name}`, icon: 'trash-can-outline', tone: 'danger', onPress: () => void actions.deleteGroup(g) },
        ]}
      />
    </Card>
  );
}
