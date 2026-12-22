// What is done to a group (contract 13), in the first app's sheets: create it with its admin, rename it, change
// who leads it (one of its members, or another admin), its files and row limit, and add researchers.
import { useState, type ReactNode } from 'react';

import { api } from '@/api';
import { Banner, Button, DetailsBox, ErrorState, Field, ListHeading, LoadingState, Sheet, TextField, type IconName } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import type { Tone } from '@/theme';

import { AccountForm } from './AccountSheets';
import { assignAdmin, assignGroup, createGroup, renameGroup, transferGroupAdmin } from './api';
import { FILES_ABOUT, FilesPanel } from './FilesPanel';
import { ALL_PERMS, PermissionSwitches, RowLimitPanel, SheetButtons, useSave, type Perms } from './panels';
import { PickList, type PickItem } from './PickList';
import { useAdmins, useGroupMembers, useUsers } from './queries';
import { groupNameProblem, type GroupRow } from './rules';
import { useTakeFile } from './useTakeFile';

/** The admins to choose from. One leads a single group: those who already do are shown, but cannot be picked. */
function AdminPicker({ current, picked, onPick }: { current?: string | null; picked: string | null; onPick: (admin: PickItem) => void }) {
  const admins = useAdmins();
  if (admins.isPending) return <LoadingState label="جارٍ تحميل المشرفين" />;
  if (admins.isError) return <ErrorState message={admins.error.message} onRetry={() => void admins.refetch()} />;
  const items = admins.data
    .filter((a) => a.id !== current)
    .map((a) => ({ id: a.id, name: a.fullName, note: a.administeredGroupId ? `يدير: ${a.administeredGroupName ?? 'مجموعة'}` : a.isActive ? a.email : 'الحساب معطل', disabled: Boolean(a.administeredGroupId) }))
    // Those free to lead come first.
    .sort((a, b) => Number(a.disabled) - Number(b.disabled));
  return <PickList items={items} picked={picked} onPick={onPick} icon="shield-account-outline" empty="لا يوجد مشرفون. أنشئ مشرفاً من تبويب «المشرفين» أولاً." />;
}

export function CreateGroupSheet({ onClose }: { onClose: () => void }) {
  const { busy, problem, setProblem, save } = useSave();
  const [name, setName] = useState('');
  const [adminId, setAdminId] = useState<string | null>(null);

  const submit = () => {
    const invalid = groupNameProblem(name) ?? (adminId ? null : 'اختر مشرف المجموعة.');
    if (invalid) return setProblem(invalid);
    void save(() => createGroup(api(), { name: name.trim(), adminId: adminId! }), 'تم إنشاء المجموعة.', onClose);
  };

  return (
    <Sheet visible title="إنشاء مجموعة عمل جديدة" subtitle="اسم المجموعة والمشرف المسؤول عنها" icon="account-multiple-plus" iconTone="teal" onClose={onClose}>
      <TextField label="اسم المجموعة" icon="badge-account-horizontal-outline" placeholder="مثال: فريق الرياض الأول" value={name} onChangeText={setName} maxLength={150} editable={!busy} />
      <ListHeading title="المشرف المسؤول" />
      <AdminPicker picked={adminId} onPick={(a) => setAdminId(a.id)} />
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <SheetButtons label="إنشاء المجموعة" icon="plus-circle-outline" variant="teal" busy={busy} onSave={submit} onCancel={onClose} />
    </Sheet>
  );
}

export type GroupView = 'edit' | 'admin' | 'transfer' | 'limit' | 'files' | 'add' | 'newMember';

export function GroupSheet({ group: g, startAt, member, onClose }: { group: GroupRow; startAt: GroupView; /** Who to hand the group to, picked before it opened. */ member?: string; onClose: () => void }) {
  const [view, setView] = useState(startAt);
  const [limit, setLimit] = useState(g.maxDataFileRows);
  const takeFile = useTakeFile(onClose);
  const scope = { kind: 'groups', id: g.id } as const;

  const heads: Record<GroupView, { title: string; subtitle?: string; icon: IconName; tone: Tone }> = {
    edit: { title: 'تعديل بيانات المجموعة', subtitle: 'اسم المجموعة والمشرف المسؤول عنها', icon: 'playlist-edit', tone: 'info' },
    admin: { title: g.adminId ? 'تعيين مشرف آخر' : 'تعيين مشرف', subtitle: g.name, icon: 'shield-account', tone: 'teal' },
    transfer: { title: 'نقل إشراف المجموعة', subtitle: g.adminName ? `${g.name} • المشرف الحالي: ${g.adminName}` : g.name, icon: 'swap-horizontal', tone: 'teal' },
    limit: { title: 'سعة صفوف بيانات المجموعة', subtitle: g.name, icon: 'database', tone: 'teal' },
    files: { title: 'ملفات واستهلاك المجموعة', subtitle: `${g.name} • ${FILES_ABOUT}`, icon: 'chart-box-outline', tone: 'teal' },
    add: { title: 'إضافة باحث', subtitle: g.name, icon: 'account-plus', tone: 'teal' },
    newMember: { title: 'إنشاء حساب باحث', subtitle: g.name, icon: 'account-plus', tone: 'primary' },
  };

  const bodies: Record<GroupView, () => ReactNode> = {
    edit: () => <EditPanel group={g} onView={setView} onDone={onClose} />,
    admin: () => <AssignPanel group={g} onDone={onClose} />,
    transfer: () => <TransferPanel group={g} member={member} onDone={onClose} />,
    limit: () => <RowLimitPanel scope={scope} current={limit} onDone={onClose} />,
    files: () => (
      <FilesPanel
        scope={scope}
        onLimit={(current) => {
          setLimit(current);
          setView('limit');
        }}
        onTake={takeFile}
      />
    ),
    add: () => <AddPanel group={g} onNew={() => setView('newMember')} onDone={onClose} />,
    newMember: () => <AccountForm kind="users" inGroup={{ id: g.id, name: g.name }} onDone={onClose} />,
  };

  const head = heads[view];
  return (
    <Sheet visible title={head.title} subtitle={head.subtitle} icon={head.icon} iconTone={head.tone} onClose={onClose}>
      {bodies[view]()}
    </Sheet>
  );
}

function EditPanel({ group: g, onView, onDone }: { group: GroupRow; onView: (view: GroupView) => void; onDone: () => void }) {
  const { busy, problem, setProblem, save } = useSave();
  const [name, setName] = useState(g.name);
  const submit = () => {
    const invalid = groupNameProblem(name);
    if (invalid) return setProblem(invalid);
    void save(() => renameGroup(api(), g.id, name.trim()), 'تم حفظ اسم المجموعة.', onDone);
  };
  return (
    <>
      <TextField label="اسم المجموعة" icon="badge-account-horizontal-outline" value={name} onChangeText={setName} maxLength={150} editable={!busy} />
      <DetailsBox>
        <Field label="المشرف الحالي:" value={g.adminId ? g.adminName : 'لا يوجد'} color={g.adminId ? 'teal' : 'warning'} />
        {g.membersCount > 0 ? <Button label="نقل الإشراف لعضو بالمجموعة" icon="swap-horizontal" size="sm" variant="secondary" onPress={() => onView('transfer')} /> : null}
        <Button label={g.adminId ? 'تعيين مشرف آخر' : 'تعيين مشرف'} icon="shield-account-outline" size="sm" variant="secondary" onPress={() => onView('admin')} />
      </DetailsBox>
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <SheetButtons label="حفظ التعديلات" icon="content-save" variant="teal" busy={busy} onSave={submit} onCancel={onDone} />
    </>
  );
}

/** Another admin, who leads no group, takes this one. */
function AssignPanel({ group: g, onDone }: { group: GroupRow; onDone: () => void }) {
  const { busy, problem, save } = useSave();
  const [admin, setAdmin] = useState<PickItem | null>(null);
  return (
    <>
      {g.adminId ? <Banner tone="info" message="تنتقل ملفات المشرف الحالي في المجموعة إلى المشرف الجديد، ويبقى هو مشرفاً بلا مجموعة." /> : null}
      <AdminPicker current={g.adminId} picked={admin?.id ?? null} onPick={setAdmin} />
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <SheetButtons
        label="تعيين المشرف"
        icon="check"
        variant="teal"
        busy={busy}
        disabled={!admin}
        onSave={() => void save(() => assignAdmin(api(), g.id, admin!.id), `أصبح ${admin!.name} مشرف المجموعة.`, onDone)}
        onCancel={onDone}
      />
    </>
  );
}

/** A member of the group becomes its admin, and the admin before becomes a member. */
function TransferPanel({ group: g, member, onDone }: { group: GroupRow; member?: string; onDone: () => void }) {
  const members = useGroupMembers(g.id);
  const { busy, problem, save } = useSave();
  const [picked, setPicked] = useState<string | null>(member ?? null);
  const [perms, setPerms] = useState<Perms>(ALL_PERMS);

  if (members.isPending) return <LoadingState label="جارٍ تحميل الأعضاء" />;
  if (members.isError) return <ErrorState message={members.error.message} onRetry={() => void members.refetch()} />;
  const items = members.data.map((m) => ({ id: m.id, name: m.fullName, note: m.isActive ? m.email : 'الحساب معطل: نشّطه أولاً', disabled: !m.isActive }));
  const chosen = items.find((m) => m.id === picked && !m.disabled);

  return (
    <>
      <Banner tone="info" message="يصبح العضو المختار مشرف المجموعة وتنتقل إليه ملفاتها. يُطلب من المشرفين، الجديد والسابق، تسجيل الدخول من جديد." />
      <ListHeading title={`اختر العضو المستلم (${formatNumber(items.length)})`} />
      <PickList items={items} picked={picked} onPick={(m) => setPicked(m.id)} icon="account-outline" empty="لا يوجد أعضاء في المجموعة. أضف عضواً أولاً." />
      {g.adminId ? (
        <>
          <ListHeading title="صلاحيات المشرف السابق كعضو" />
          <PermissionSwitches value={perms} onChange={setPerms} />
        </>
      ) : null}
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <SheetButtons
        label="تأكيد نقل الإشراف"
        icon="swap-horizontal"
        variant="teal"
        busy={busy}
        disabled={!chosen}
        onSave={() =>
          void save(
            () => transferGroupAdmin(api(), g.id, chosen!.id, perms),
            (r) => `أصبح ${r.newAdminName} مشرف المجموعة. انتقل إليه ${formatNumber(r.transferredDataFilesCount)} ملف بيانات و${formatNumber(r.transferredCheckFilesCount)} ملف تشييك.`,
            onDone,
          )
        }
        onCancel={onDone}
      />
    </>
  );
}

/** Someone with an account, from any group or none; or a new account. */
function AddPanel({ group: g, onNew, onDone }: { group: GroupRow; onNew: () => void; onDone: () => void }) {
  const users = useUsers();
  const { busy, problem, save } = useSave();
  const [picked, setPicked] = useState<PickItem | null>(null);
  if (users.isPending) return <LoadingState label="جارٍ تحميل الباحثين" />;
  if (users.isError) return <ErrorState message={users.error.message} onRetry={() => void users.refetch()} />;
  const items = users.data
    .filter((u) => u.groupId !== g.id)
    .map((u) => ({ id: u.id, name: u.fullName, note: u.groupName ? `الآن في «${u.groupName}»، ويُنقل منها` : 'بدون مجموعة', free: !u.groupId }))
    .sort((a, b) => Number(b.free) - Number(a.free));
  return (
    <>
      <Button label="إنشاء باحث جديد في المجموعة" icon="account-plus-outline" variant="secondary" onPress={onNew} fullWidth />
      <ListHeading title="أو اختر باحثاً مسجلاً" />
      <PickList items={items} picked={picked?.id} onPick={setPicked} icon="account-outline" empty="كل الباحثين المسجلين في هذه المجموعة." />
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <SheetButtons
        label="إضافة إلى المجموعة"
        icon="check"
        variant="teal"
        busy={busy}
        disabled={!picked}
        onSave={() => void save(() => assignGroup(api(), picked!.id, g.id), `أُضيف «${picked!.name}» إلى المجموعة.`, onDone)}
        onCancel={onDone}
      />
    </>
  );
}
