// An admin's or a user's account (contract 13), in the first app's look: create, details with record/check, edit,
// subscription, files and usage, row limit; for an admin without a group, back to a plain user; for a user, the
// group, and becoming an admin. One sheet that changes its content, as iOS shows one popup at a time; questions open once it is closed.
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { afterPopup, AppText, Avatar, Badge, Banner, Button, DetailsBox, Divider, Field, LabeledSwitch, ListHeading, SelectRow, Sheet, TextField, type IconName } from '@/components/ui';
import { PERMISSION_INFO } from '@/features/account/permissions';
import { formatDateTime } from '@/lib/format';
import { useTheme, type Tone } from '@/theme';

import { assignGroup, createAdmin, createUser, demoteAdmin, setFeatures, updateAdmin, updateUser, type AccountKind, type FilesScope } from './api';
import { FILES_ABOUT, FilesPanel } from './FilesPanel';
import { ALL_PERMS, GroupPicker, NO_PERMS, PermissionSwitches, RowLimitPanel, SheetButtons, useSave, type Perms } from './panels';
import { accountProblem, rowLimitText, subscriptionText, type AdminRow, type GroupPick, type UserRow } from './rules';
import { SubscriptionPanel } from './SubscriptionPanel';
import { useSuperActions } from './useSuperActions';
import { useTakeFile } from './useTakeFile';

type Account = AdminRow | UserRow;

/** Create (no account) or edit an account. Creating a user also takes a group and permissions. */
export function AccountForm({ kind, account, inGroup, onDone }: { kind: AccountKind; account?: Account; inGroup?: GroupPick; onDone: () => void }) {
  const { busy, problem, setProblem, save } = useSave();
  const [form, setForm] = useState({ fullName: account?.fullName ?? '', email: account?.email ?? '', password: '' });
  const [group, setGroup] = useState<GroupPick | null>(inGroup ?? null);
  const [picking, setPicking] = useState(false);
  const [perms, setPerms] = useState<Perms>(NO_PERMS);
  const creating = !account;
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  if (picking)
    return (
      <>
        <ListHeading title="اختر المجموعة" />
        <GroupPicker
          picked={group?.id ?? null}
          onPick={(g) => {
            setGroup(g);
            setPicking(false);
          }}
        />
        <Button label="رجوع" variant="ghost" onPress={() => setPicking(false)} fullWidth />
      </>
    );

  const submit = () => {
    const invalid = accountProblem(form, creating);
    if (invalid) return setProblem(invalid);
    const fullName = form.fullName.trim();
    const email = form.email.trim();
    if (creating) {
      const action: () => Promise<unknown> =
        kind === 'admins'
          ? () => createAdmin(api(), { fullName, email, password: form.password })
          : () => createUser(api(), { fullName, email, password: form.password, ...(group ? { groupId: group.id } : {}), permissions: perms });
      void save(action, 'تم إنشاء الحساب.', onDone);
    } else {
      const body = { fullName, email, ...(form.password ? { newPassword: form.password } : {}) };
      const action: () => Promise<unknown> = kind === 'admins' ? () => updateAdmin(api(), account.id, body) : () => updateUser(api(), account.id, body);
      void save(action, 'تم حفظ البيانات.', onDone);
    }
  };

  return (
    <>
      <TextField label="الاسم الكامل" icon="account-outline" placeholder="مثال: محمد الغامدي" value={form.fullName} onChangeText={set('fullName')} maxLength={150} editable={!busy} />
      <TextField label="البريد الإلكتروني" icon="at" placeholder="user@carfind.com" value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} ltr editable={!busy} />
      <TextField
        icon={creating ? 'lock-outline' : 'lock-reset'}
        label={creating ? 'كلمة المرور' : 'كلمة مرور جديدة (اختياري)'}
        value={form.password}
        onChangeText={set('password')}
        secure
        ltr
        autoCapitalize="none"
        autoComplete="new-password"
        hint={creating ? '8 أحرف على الأقل' : 'اتركها فارغة إن لم ترد تغييرها. 8 أحرف على الأقل.'}
        editable={!busy}
      />
      {creating && kind === 'users' ? (
        <>
          <Button label={group ? `المجموعة: ${group.name}` : 'اختيار مجموعة'} icon="account-group-outline" variant="secondary" onPress={() => setPicking(true)} fullWidth />
          {group ? <Button label="بدون مجموعة" size="sm" variant="ghost" onPress={() => setGroup(null)} /> : null}
          <ListHeading title="الصلاحيات" />
          <PermissionSwitches value={perms} onChange={setPerms} />
        </>
      ) : null}
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <SheetButtons label={creating ? 'إنشاء الحساب' : 'حفظ التعديلات'} icon={creating ? 'account-plus' : 'content-save'} busy={busy} onSave={submit} onCancel={onDone} />
    </>
  );
}

export function CreateAccountSheet({ kind, inGroup, onClose }: { kind: AccountKind; inGroup?: GroupPick; onClose: () => void }) {
  return (
    <Sheet
      visible
      title={kind === 'admins' ? 'إنشاء حساب مشرف' : 'إنشاء حساب باحث'}
      subtitle={kind === 'admins' ? 'مشرف جديد يدير مجموعة وباحثيها' : 'باحث جديد بصلاحياته ومجموعته'}
      icon={kind === 'admins' ? 'shield-account' : 'account-plus'}
      onClose={onClose}
    >
      <AccountForm kind={kind} inGroup={inGroup} onDone={onClose} />
    </Sheet>
  );
}

export type AccountView = 'details' | 'edit' | 'subscription' | 'files' | 'limit' | 'demote' | 'group';

/** The account sheet. Mount it per account (key) so it starts fresh. */
export function AccountSheet({ kind, account, startAt = 'details', onClose }: { kind: AccountKind; account: Account; startAt?: AccountView; onClose: () => void }) {
  const actions = useSuperActions();
  const takeFile = useTakeFile(onClose);
  const [view, setView] = useState(startAt);
  const [limit, setLimit] = useState<number | null>(kind === 'users' ? (account as UserRow).maxDataFileRows : null);

  const groupId = kind === 'admins' ? (account as AdminRow).administeredGroupId : (account as UserRow).groupId;
  const groupName = kind === 'admins' ? (account as AdminRow).administeredGroupName : (account as UserRow).groupName;
  // Whoever is in a group, or leads one, counts on the group.
  const scope: FilesScope = groupId ? { kind: 'groups', id: groupId } : { kind: 'users', id: account.id };
  const leave = (next: () => void) => {
    onClose();
    afterPopup(next);
  };

  const who = kind === 'admins' ? 'المشرف' : 'الباحث';
  const heads: Record<AccountView, { title: string; subtitle?: string; icon: IconName; tone: Tone }> = {
    details: { title: `حساب ${who}`, icon: kind === 'admins' ? 'shield-account' : 'account', tone: 'primary' },
    edit: { title: `تعديل بيانات ${who}`, subtitle: account.fullName, icon: 'account-edit', tone: 'info' },
    subscription: { title: `فترة اشتراك ${who}`, subtitle: `${account.fullName} (${account.email})`, icon: 'timer-sand', tone: 'teal' },
    files: { title: groupId ? 'ملفات واستهلاك المجموعة' : `ملفات واستهلاك ${who}`, subtitle: groupName ? `${account.fullName} • ${groupName}` : `${account.fullName} • ${FILES_ABOUT}`, icon: 'chart-box-outline', tone: 'teal' },
    limit: { title: 'حد صفوف البيانات', subtitle: groupName ?? account.fullName, icon: 'database', tone: 'teal' },
    demote: { title: 'تحويل المشرف إلى مستخدم', subtitle: `${account.fullName} (${account.email})`, icon: 'account-convert', tone: 'warning' },
    group: { title: groupId ? 'نقل إلى مجموعة أخرى' : 'تعيين مجموعة', subtitle: account.fullName, icon: 'account-multiple-plus', tone: 'teal' },
  };
  const head = heads[view];

  let body: ReactNode;
  if (view === 'edit') body = <AccountForm kind={kind} account={account} onDone={onClose} />;
  else if (view === 'subscription') body = <SubscriptionPanel kind={kind} account={account} onDone={onClose} />;
  else if (view === 'files')
    body = (
      <FilesPanel
        scope={scope}
        onLimit={(current) => {
          setLimit(current);
          setView('limit');
        }}
        onTake={takeFile}
      />
    );
  else if (view === 'limit') body = <RowLimitPanel scope={scope} current={limit} onDone={onClose} />;
  else if (view === 'demote') body = <DemotePanel admin={account as AdminRow} onDone={onClose} />;
  else if (view === 'group') body = <GroupPanel user={account as UserRow} onDone={onClose} />;
  else
    body = (
      <DetailsPanel
        kind={kind}
        account={account}
        onView={setView}
        onToggle={() => leave(() => void actions.toggleAccount(kind, account))}
        onResetDevice={() => leave(() => void actions.resetDevice(kind, account))}
        onLeaveGroup={() => leave(() => void actions.leaveGroup(account, groupName ?? ''))}
        onPromote={() => leave(() => void actions.promote(account))}
        onDelete={() => leave(() => void actions.deleteAccount(kind, account))}
      />
    );

  return (
    <Sheet visible title={head.title} subtitle={head.subtitle} icon={head.icon} iconTone={head.tone} onClose={onClose}>
      {body}
    </Sheet>
  );
}

function DetailsPanel({
  kind,
  account: a,
  onView,
  onToggle,
  onResetDevice,
  onLeaveGroup,
  onPromote,
  onDelete,
}: {
  kind: AccountKind;
  account: Account;
  onView: (view: AccountView) => void;
  onToggle: () => void;
  onResetDevice: () => void;
  onLeaveGroup: () => void;
  onPromote: () => void;
  onDelete: () => void;
}) {
  const { spacing } = useTheme();
  const { busy, problem, save } = useSave();
  // Shown at once; put back when the server refuses.
  const [features, setShown] = useState({ canRecord: a.canRecord, canCheck: a.canCheck });
  const admin = kind === 'admins' ? (a as AdminRow) : null;
  const user = kind === 'users' ? (a as UserRow) : null;
  const half = { flex: 1, paddingHorizontal: spacing.sm };

  const change = (key: keyof typeof features, value: boolean) => {
    const before = features;
    const next = { ...features, [key]: value };
    setShown(next);
    void save(() => setFeatures(api(), kind, a.id, next), null).then((ok) => {
      if (!ok) setShown(before);
    });
  };

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar active={a.isActive} size={52} icon={admin ? 'shield' : 'account'} />
        <View style={{ flex: 1 }}>
          <AppText variant="title" weight="bold">
            {a.fullName}
          </AppText>
          <AppText variant="label" color="textMuted" style={{ writingDirection: 'ltr', textAlign: 'right' }}>
            {a.email}
          </AppText>
        </View>
        <Badge text={a.isActive ? 'حساب نشط' : 'حساب معطل'} tone={a.isActive ? 'primary' : 'danger'} />
      </View>
      <DetailsBox>
        {admin ? <Field label="المجموعة المدارة" value={admin.administeredGroupName ?? 'لم تُعيّن مجموعة بعد'} color={admin.administeredGroupName ? 'teal' : 'warning'} /> : null}
        {user ? <Field label="المجموعة" value={user.groupName ?? 'بدون مجموعة'} color={user.groupName ? 'teal' : 'warning'} /> : null}
        <Field label="الاشتراك" value={subscriptionText(a.subscriptionExpiresAt, new Date())} />
        <Field label="تاريخ الإنشاء" value={formatDateTime(a.createdAt)} />
        {user ? (
          <>
            <Field label="حد صفوف البيانات" value={user.groupId ? 'حسب المجموعة' : rowLimitText(user.maxDataFileRows)} />
            <Field
              label="الصلاحيات"
              value={(Object.keys(user.permissions) as (keyof UserRow['permissions'])[]).filter((k) => user.permissions[k]).map((k) => PERMISSION_INFO[k].label).join('، ') || 'لا شيء'}
            />
          </>
        ) : null}
      </DetailsBox>

      <View style={{ gap: spacing.sm }}>
        <AppText variant="label" weight="bold" color="textMuted">
          صلاحيات الميزات
        </AppText>
        <DetailsBox>
          <LabeledSwitch label="التسجيل الصوتي" accessibilityLabel="التسجيل" hint="إنشاء جلسات تسجيل جديدة" value={features.canRecord} onChange={(v) => change('canRecord', v)} disabled={busy} />
          <Divider />
          <LabeledSwitch label="التشييك الميداني" accessibilityLabel="التشييك" hint="جلسات التشييك وفحص اللوحات" value={features.canCheck} onChange={(v) => change('canCheck', v)} disabled={busy} />
        </DetailsBox>
        {problem ? <Banner tone="danger" message={problem} /> : null}
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="تعديل البيانات" icon="playlist-edit" variant="secondary" onPress={() => onView('edit')} style={half} />
        <Button label={a.isActive ? 'تعطيل الحساب' : 'تنشيط الحساب'} icon={a.isActive ? 'cancel' : 'check-circle-outline'} variant={a.isActive ? 'danger' : 'primary'} onPress={onToggle} style={half} />
      </View>
      <View style={{ gap: spacing.sm }}>
        <Row label="الاشتراك" about="تمديد الفترة أو تحديد تاريخ الانتهاء" icon="timer-sand" tone="teal" onPress={() => onView('subscription')} />
        <Row label="فك ارتباط الجهاز" about="ليدخل من هاتف جديد" icon="cellphone-remove" tone="warning" onPress={onResetDevice} />
        <Row label="الملفات والاستهلاك" about={FILES_ABOUT} icon="chart-box-outline" tone="info" onPress={() => onView('files')} />
        {user ? (
          <>
            <Row label={user.groupId ? 'نقل إلى مجموعة' : 'تعيين مجموعة'} about={user.groupName ? `الآن في «${user.groupName}»` : 'ليس في مجموعة الآن'} icon="account-group-outline" tone="teal" onPress={() => onView('group')} />
            {user.groupId ? (
              <Row label="إزالة من المجموعة" about="يبقى الحساب بلا مجموعة" icon="account-remove-outline" tone="danger" onPress={onLeaveGroup} />
            ) : (
              <Row label="حد صفوف البيانات" about={rowLimitText(user.maxDataFileRows)} icon="database-cog-outline" tone="info" onPress={() => onView('limit')} />
            )}
            <Row
              label="ترقية إلى مشرف"
              about={user.groupId ? 'أزله من مجموعته أولاً، أو انقل إليه إشرافها من صفحتها' : 'ينتقل إلى المشرفين ويستطيع إدارة مجموعة'}
              icon="shield-crown"
              tone="violet"
              disabled={Boolean(user.groupId)}
              onPress={onPromote}
            />
          </>
        ) : null}
        {admin ? (
          <Row
            label="تحويل إلى مستخدم"
            about={admin.administeredGroupId ? `انقل إشراف «${admin.administeredGroupName ?? 'مجموعته'}» إلى عضو آخر أولاً` : 'إزالة دور المشرف مع ضبط صلاحياته'}
            icon="account-convert"
            tone="warning"
            disabled={Boolean(admin.administeredGroupId)}
            onPress={() => onView('demote')}
          />
        ) : null}
      </View>
      {/* The server refuses to delete whoever leads a group. */}
      {admin?.administeredGroupId ? null : <Button label={admin ? 'حذف حساب المشرف' : 'حذف المستخدم'} icon="trash-can-outline" variant="dangerOutline" onPress={onDelete} fullWidth />}
    </>
  );
}

function Row({ label, about, icon, tone, disabled, onPress }: { label: string; about: string; icon: IconName; tone: Tone; disabled?: boolean; onPress: () => void }) {
  return <SelectRow role="button" label={label} subtitle={about} icon={icon} tone={tone} selected={false} disabled={disabled} onPress={onPress} />;
}

/** An admin without a group becomes a plain user; they sign in again as one. */
function DemotePanel({ admin, onDone }: { admin: AdminRow; onDone: () => void }) {
  const { busy, problem, save } = useSave();
  const [perms, setPerms] = useState<Perms>(ALL_PERMS);
  return (
    <>
      <Banner tone="warning" message="يُزال دور المشرف عن هذا الحساب ويصبح مستخدماً بلا مجموعة. يبقى اشتراكه وصلاحيات التسجيل والتشييك، ويسجّل الدخول من جديد." />
      {admin.isActive ? null : <Banner tone="danger" message="هذا الحساب معطل الآن، ويبقى معطلاً بعد التحويل." />}
      <ListHeading title="صلاحيات المستخدم بعد التحويل" />
      <PermissionSwitches value={perms} onChange={setPerms} />
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <SheetButtons label="تأكيد التحويل" icon="account-convert" variant="warning" busy={busy} onSave={() => void save(() => demoteAdmin(api(), admin.id, perms), `أصبح ${admin.fullName} مستخدماً عادياً.`, onDone)} onCancel={onDone} />
    </>
  );
}

function GroupPanel({ user, onDone }: { user: UserRow; onDone: () => void }) {
  const { busy, problem, save } = useSave();
  const [group, setGroup] = useState<GroupPick | null>(null);
  return (
    <>
      {user.groupId ? <Banner tone="info" message={`ينتقل من «${user.groupName}» إلى المجموعة التي تختارها. ملفاته التي رفعها تبقى في مجموعته الحالية.`} /> : null}
      <GroupPicker current={user.groupId} picked={group?.id ?? null} onPick={setGroup} />
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <SheetButtons
        label={user.groupId ? 'تأكيد النقل' : 'تأكيد التعيين'}
        icon="account-check"
        variant="teal"
        busy={busy}
        disabled={!group}
        onSave={() => void save(() => assignGroup(api(), user.id, group!.id), `أصبح ${user.fullName} في مجموعة «${group!.name}».`, onDone)}
        onCancel={onDone}
      />
    </>
  );
}
