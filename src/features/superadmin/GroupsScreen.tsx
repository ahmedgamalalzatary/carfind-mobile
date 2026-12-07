// Groups (contract 13): counts, filters (all / active / disabled / without admin), search (name or
// admin), create (name + admin); the group sheet: supervisor, members (search, add, remove), rename,
// activate/deactivate, assign admin, data row limit, delete when empty.
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { ActionBar, AppText, Avatar, Badge, Banner, Button, Card, DetailsBox, Divider, EmptyState, ErrorState, Field, FilterChips, ListHeading, LoadingState, SearchBox, SectionHeader, Sheet, StatGrid, StatTile, TextField, ThemedRefreshControl, useConfirm } from '@/components/ui';
import { formatDate, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { assignAdmin, assignGroup, createGroup, deleteGroup, removeFromGroup, renameGroup, setGroupRowLimit, toggleGroup } from './api';
import { LookupPanel, RowLimitPanel, useRun } from './panels';
import { useGroupMembers, useGroups } from './queries';
import { filterGroups, GROUP_FILTERS, groupKpis, groupNameProblem, rowLimitText, type GroupFilter, type GroupRow, type Lookup } from './rules';

export function GroupsScreen() {
  const { spacing } = useTheme();
  const groups = useGroups();
  const [filter, setFilter] = useState<GroupFilter>('all');
  const [search, setSearch] = useState('');
  const [opened, setOpened] = useState<GroupRow | null>(null);
  const [creating, setCreating] = useState(false);

  let body;
  if (groups.isPending) body = <LoadingState />;
  else if (groups.isError) body = <ErrorState message={groups.error.message} onRetry={() => void groups.refetch()} />;
  else {
    const k = groupKpis(groups.data);
    const shown = filterGroups(groups.data, filter, search);
    body = (
      <>
        <StatGrid>
          <StatTile label="الكل" value={k.total} icon="sitemap-outline" tone="info" />
          <StatTile label="نشطة" value={k.active} icon="check-circle-outline" tone="success" />
          <StatTile label="موقوفة" value={k.disabled} icon="cancel" tone="danger" />
          <StatTile label="بدون مشرف" value={k.noAdmin} icon="account-alert-outline" tone="warning" />
          <StatTile label="الأعضاء" value={k.members} icon="account-multiple-outline" tone="teal" />
        </StatGrid>
        <FilterChips options={GROUP_FILTERS.map(([value, label]) => ({ value, label }))} value={filter} onChange={setFilter} />
        {shown.length ? (
          shown.map((g) => <GroupCard key={g.id} group={g} onPress={() => setOpened(g)} />)
        ) : (
          <EmptyState title="لا توجد مجموعات" hint={search ? 'غيّر كلمة البحث.' : 'أنشئ أول مجموعة.'} />
        )}
      </>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<ThemedRefreshControl refreshing={groups.isRefetching} onRefresh={() => void groups.refetch()} />}
    >
      <Button label="مجموعة جديدة" icon="account-multiple-plus-outline" onPress={() => setCreating(true)} fullWidth />
      <SearchBox placeholder="بحث بالاسم أو المشرف" onSearch={setSearch} />
      {body}
      {opened ? <GroupSheet key={opened.id} group={opened} onClose={() => setOpened(null)} /> : null}
      {creating ? <CreateGroupSheet onClose={() => setCreating(false)} /> : null}
    </ScrollView>
  );
}

function GroupCard({ group: g, onPress }: { group: GroupRow; onPress: () => void }) {
  const { spacing } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`المجموعة ${g.name}`} onPress={onPress}>
      <Card>
        <SectionHeader
          title={g.name}
          subtitle={g.adminId ? `المشرف: ${g.adminName}` : 'بدون مشرف'}
          icon="account-group"
          tone={g.isActive ? 'primary' : 'neutral'}
          trailing={<Badge text={g.isActive ? 'نشطة' : 'موقوفة'} tone={g.isActive ? 'success' : 'danger'} />}
        />
        <Divider />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          <Badge text={`${formatNumber(g.membersCount)} عضو`} tone="teal" icon="account-multiple-outline" />
          <Badge text={`حد البيانات: ${rowLimitText(g.maxDataFileRows)}`} tone="info" icon="database-outline" />
        </View>
      </Card>
    </Pressable>
  );
}

function CreateGroupSheet({ onClose }: { onClose: () => void }) {
  const { spacing } = useTheme();
  const { busy, run } = useRun();
  const [name, setName] = useState('');
  const [admin, setAdmin] = useState<Lookup | null>(null);
  const [picking, setPicking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = () => {
    const invalid = groupNameProblem(name) ?? (admin ? null : 'اختر مشرف المجموعة.');
    setProblem(invalid);
    if (!invalid) void run('create', () => createGroup(api(), { name: name.trim(), adminId: admin!.id }), 'تم إنشاء المجموعة.', onClose);
  };
  return (
    <Sheet visible title="مجموعة جديدة" icon="account-multiple-plus-outline" onClose={onClose}>
      {picking ? (
        <LookupPanel
          kind="admins"
          onCancel={() => setPicking(false)}
          onPick={(a) => {
            setAdmin(a);
            setPicking(false);
          }}
        />
      ) : (
        <View style={{ gap: spacing.sm }}>
          <TextField label="اسم المجموعة" icon="account-group-outline" value={name} onChangeText={setName} maxLength={150} />
          <Button label={admin ? `المشرف: ${admin.name}` : 'اختيار مشرف'} icon="account-tie" variant="secondary" onPress={() => setPicking(true)} fullWidth />
          {problem ? <Banner tone="danger" message={problem} /> : null}
          <Button label="إنشاء" onPress={save} loading={busy === 'create'} fullWidth />
        </View>
      )}
    </Sheet>
  );
}

type View_ = 'details' | 'rename' | 'admin' | 'limit' | 'add';

function GroupSheet({ group: g, onClose }: { group: GroupRow; onClose: () => void }) {
  const { spacing } = useTheme();
  const confirm = useConfirm();
  const { busy, run } = useRun();
  const members = useGroupMembers(g.id);
  const [view, setView] = useState<View_>('details');
  const [active, setActive] = useState(g.isActive);
  const [adminName, setAdminName] = useState(g.adminId ? g.adminName : null);
  const [name, setName] = useState(g.name);
  const [problem, setProblem] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const back = () => setView('details');
  const count = members.data?.length ?? g.membersCount;

  const toggle = () =>
    void confirm({
      title: active ? 'إيقاف المجموعة؟' : 'تفعيل المجموعة؟',
      message: active ? 'إيقاف المجموعة يعني أنه لا يستطيع أعضاؤها الدخول حتى تُفعّل من جديد.' : 'يستطيع أعضاء المجموعة الدخول من جديد.',
      confirmLabel: active ? 'إيقاف' : 'تفعيل',
      destructive: active,
    }).then((yes) => {
      if (yes) void run('toggle', () => toggleGroup(api(), g.id), active ? 'تم إيقاف المجموعة.' : 'تم تفعيل المجموعة.', () => setActive(!active));
    });

  const remove = () =>
    void confirm({ title: 'حذف المجموعة؟', message: `تُحذف «${g.name}» نهائياً.`, confirmLabel: 'حذف', destructive: true }).then((yes) => {
      if (yes) void run('delete', () => deleteGroup(api(), g.id), 'حُذفت المجموعة.', onClose);
    });

  const removeMember = (memberId: string, memberName: string) =>
    void confirm({ title: 'إزالة العضو؟', message: `يخرج ${memberName} من «${g.name}».`, confirmLabel: 'إزالة', destructive: true }).then((yes) => {
      if (yes) void run(`member-${memberId}`, () => removeFromGroup(api(), memberId), 'أُزيل المستخدم من المجموعة.');
    });

  const rename = () => {
    const invalid = groupNameProblem(name);
    setProblem(invalid);
    if (!invalid) void run('rename', () => renameGroup(api(), g.id, name.trim()), 'تم حفظ اسم المجموعة.', back);
  };

  let body;
  if (view === 'rename')
    body = (
      <View style={{ gap: spacing.sm }}>
        <TextField label="اسم المجموعة" icon="account-group-outline" value={name} onChangeText={setName} maxLength={150} />
        {problem ? <Banner tone="danger" message={problem} /> : null}
        <Button label="حفظ" onPress={rename} loading={busy === 'rename'} fullWidth />
        <Button label="رجوع" variant="ghost" onPress={back} fullWidth />
      </View>
    );
  else if (view === 'admin')
    body = (
      <LookupPanel
        kind="admins"
        onCancel={back}
        onPick={(a) => void run('admin', () => assignAdmin(api(), g.id, a.id), `أصبح ${a.name} مشرف المجموعة.`, () => (setAdminName(a.name), back()))}
      />
    );
  else if (view === 'add')
    body = (
      <LookupPanel
        kind="users"
        onCancel={back}
        onPick={(u) => void run('add', () => assignGroup(api(), u.id, g.id), `أُضيف «${u.name}» إلى المجموعة.`, back)}
      />
    );
  else if (view === 'limit') body = <RowLimitPanel current={g.maxDataFileRows} onSave={(v) => setGroupRowLimit(api(), g.id, v)} onDone={back} />;
  else {
    const term = search.trim().toLowerCase();
    const shown = (members.data ?? []).filter((m) => !term || m.fullName.toLowerCase().includes(term) || m.email.toLowerCase().includes(term));
    body = (
      <View style={{ gap: spacing.md }}>
        <Card>
          <SectionHeader
            title="المشرف"
            subtitle={adminName ?? 'بدون مشرف'}
            icon="account-tie"
            tone={adminName ? 'primary' : 'warning'}
            trailing={<Badge text={active ? 'نشطة' : 'موقوفة'} tone={active ? 'success' : 'danger'} />}
          />
          <DetailsBox>
            <Field label="أُنشئت" value={formatDate(g.createdAt)} />
            <Field label="حد صفوف البيانات" value={rowLimitText(g.maxDataFileRows)} />
          </DetailsBox>
          <ActionBar
            actions={[
              { label: 'إضافة عضو', icon: 'account-plus-outline', onPress: () => setView('add') },
              { label: 'تعديل الاسم', icon: 'pencil-outline', tone: 'warning', onPress: () => setView('rename') },
              { label: adminName ? 'تغيير المشرف' : 'تعيين مشرف', icon: 'account-switch-outline', tone: 'teal', onPress: () => setView('admin') },
              { label: 'حد البيانات', accessibilityLabel: 'حد صفوف البيانات', icon: 'database-cog-outline', tone: 'info', onPress: () => setView('limit') },
            ]}
          />
        </Card>
        <ListHeading title={`الأعضاء (${formatNumber(count)})`} />
        <SearchBox placeholder="بحث في الأعضاء" onSearch={setSearch} delayMs={0} />
        {members.isPending ? (
          <LoadingState />
        ) : members.isError ? (
          <ErrorState message={members.error.message} onRetry={() => void members.refetch()} />
        ) : shown.length ? (
          shown.map((m) => (
            <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
              <Avatar size={36} />
              <View style={{ flex: 1 }}>
                <AppText weight="semibold">{m.fullName}</AppText>
                <AppText variant="caption" color="textMuted">
                  {m.email}
                </AppText>
              </View>
              <Button
                label="إزالة"
                icon="account-remove-outline"
                size="sm"
                variant="ghost"
                accessibilityLabel={`إزالة ${m.fullName}`}
                loading={busy === `member-${m.id}`}
                onPress={() => removeMember(m.id, m.fullName)}
              />
            </View>
          ))
        ) : (
          <AppText color="textMuted">لا يوجد أعضاء.</AppText>
        )}
        <Button label={active ? 'إيقاف المجموعة' : 'تفعيل المجموعة'} icon={active ? 'pause-circle-outline' : 'play-circle-outline'} variant={active ? 'secondary' : 'primary'} onPress={toggle} loading={busy === 'toggle'} fullWidth />
        <Button label="حذف المجموعة" icon="trash-can-outline" variant="danger" onPress={remove} disabled={count > 0} loading={busy === 'delete'} fullWidth />
        {count > 0 ? (
          <AppText variant="caption" color="textMuted">
            لا تُحذف المجموعة إلا وهي فارغة.
          </AppText>
        ) : null}
      </View>
    );
  }

  return (
    <Sheet visible title={name} icon="account-group" onClose={onClose}>
      {body}
    </Sheet>
  );
}
