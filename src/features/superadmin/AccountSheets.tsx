// An admin or user account (contract 13): create, edit, activate/deactivate, reset device,
// subscription, record/check features; for users also the group, data row limit and delete.
import { useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { ActionBar, AppText, Badge, Banner, Button, DetailsBox, Divider, Field, LabeledSwitch, ListHeading, PersonHero, Sheet, TextField, useConfirm } from '@/components/ui';
import { PERMISSION_INFO } from '@/features/account/permissions';
import { formatDate, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import {
  assignGroup,
  createAdmin,
  createUser,
  deleteUser,
  removeFromGroup,
  resetDevice,
  setFeatures,
  setUserRowLimit,
  toggleAccount,
  updateAdmin,
  updateUser,
  type AccountKind,
} from './api';
import { LookupPanel, NO_PERMS, PermissionSwitches, RowLimitPanel, SubscriptionPanel, useRun, type Perms } from './panels';
import { accountProblem, rowLimitText, subscriptionText, type AdminRow, type DeleteResult, type Lookup, type UserRow } from './rules';

/** Create (no account) or edit an account. Creating a user also takes a group and permissions. */
export function AccountForm({ kind, account, onDone }: { kind: AccountKind; account?: AdminRow | UserRow; onDone: () => void }) {
  const { spacing } = useTheme();
  const { busy, run } = useRun();
  const [form, setForm] = useState({ fullName: account?.fullName ?? '', email: account?.email ?? '', password: '' });
  const [group, setGroup] = useState<Lookup | null>(null);
  const [picking, setPicking] = useState(false);
  const [perms, setPerms] = useState<Perms>(NO_PERMS);
  const [problem, setProblem] = useState<string | null>(null);
  const creating = !account;
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  if (picking)
    return (
      <LookupPanel
        kind="groups"
        onPick={(g) => {
          setGroup(g);
          setPicking(false);
        }}
        onCancel={() => setPicking(false)}
      />
    );

  const save = () => {
    const invalid = accountProblem(form, creating);
    setProblem(invalid);
    if (invalid) return;
    const fullName = form.fullName.trim();
    const email = form.email.trim();
    if (creating) {
      const action: () => Promise<unknown> =
        kind === 'admins'
          ? () => createAdmin(api(), { fullName, email, password: form.password })
          : () => createUser(api(), { fullName, email, password: form.password, ...(group ? { groupId: group.id } : {}), permissions: perms });
      void run('save', action, 'تم إنشاء الحساب.', onDone);
    } else {
      const body = { fullName, email, ...(form.password ? { newPassword: form.password } : {}) };
      const action: () => Promise<unknown> = kind === 'admins' ? () => updateAdmin(api(), account.id, body) : () => updateUser(api(), account.id, body);
      void run('save', action, 'تم حفظ البيانات.', onDone);
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <TextField label="الاسم" icon="badge-account-horizontal-outline" value={form.fullName} onChangeText={set('fullName')} maxLength={150} />
      <TextField label="البريد الإلكتروني" icon="email-outline" value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" ltr />
      <TextField
        icon="lock-outline"
        label={creating ? 'كلمة المرور' : 'كلمة مرور جديدة (اختياري)'}
        value={form.password}
        onChangeText={set('password')}
        secure
        hint="8 أحرف على الأقل"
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
      <Button label={creating ? 'إنشاء' : 'حفظ'} icon="check" onPress={save} loading={busy === 'save'} fullWidth />
      <Button label="إلغاء" variant="ghost" onPress={onDone} fullWidth />
    </View>
  );
}

type View_ = 'details' | 'edit' | 'subscription' | 'group' | 'limit';

/** The account sheet. Mount it per account (key) so it starts fresh. */
export function AccountSheet({ kind, account, onClose }: { kind: AccountKind; account: AdminRow | UserRow; onClose: () => void }) {
  const { spacing } = useTheme();
  const confirm = useConfirm();
  const { busy, run } = useRun();
  const [view, setView] = useState<View_>('details');
  // Shown at once after a change; the list behind reloads.
  const [active, setActive] = useState(account.isActive);
  const [features, setFeaturesState] = useState({ canRecord: account.canRecord, canCheck: account.canCheck });
  const user = kind === 'users' ? (account as UserRow) : null;
  const admin = kind === 'admins' ? (account as AdminRow) : null;
  const [groupName, setGroupName] = useState(user?.groupName ?? null);
  const back = () => setView('details');

  const toggle = () =>
    void confirm({
      title: active ? 'إيقاف الحساب؟' : 'تفعيل الحساب؟',
      message: active ? `لن يستطيع ${account.fullName} الدخول حتى يُفعّل من جديد.` : `يستطيع ${account.fullName} الدخول من جديد.`,
      confirmLabel: active ? 'إيقاف' : 'تفعيل',
      destructive: active,
    }).then((yes) => {
      if (yes) void run('toggle', () => toggleAccount(api(), kind, account.id), active ? 'تم إيقاف الحساب.' : 'تم تفعيل الحساب.', () => setActive(!active));
    });

  const changeFeature = (key: 'canRecord' | 'canCheck', value: boolean) => {
    const next = { ...features, [key]: value };
    setFeaturesState(next);
    void run('features', () => setFeatures(api(), kind, account.id, next), 'تم تحديث صلاحيات التسجيل والتشييك.').then((ok) => {
      if (!ok) setFeaturesState(features);
    });
  };

  const reset = () =>
    void confirm({
      title: 'إعادة تعيين الجهاز؟',
      message: `يُفك ربط ${account.fullName} بهاتفه الحالي، ويربط هاتفه الجديد عند تسجيل الدخول القادم.`,
      confirmLabel: 'إعادة التعيين',
    }).then((yes) => {
      if (yes) void run('reset', () => resetDevice(api(), kind, account.id), 'تمت إعادة تعيين الجهاز.');
    });

  const leaveGroup = () =>
    void confirm({
      title: 'إزالة من المجموعة؟',
      message: `يخرج ${account.fullName} من «${groupName}».`,
      confirmLabel: 'إزالة',
      destructive: true,
    }).then((yes) => {
      if (yes) void run('group', () => removeFromGroup(api(), account.id), 'أُزيل المستخدم من المجموعة.', () => setGroupName(null));
    });

  const remove = () =>
    void confirm({
      title: 'حذف المستخدم؟',
      message: 'يُحذف الحساب نهائياً، وتنتقل ملفات البيانات والتشييك التي رفعها إلى مشرف مجموعته.',
      confirmLabel: 'حذف',
      destructive: true,
    }).then((yes) => {
      if (yes)
        void run(
          'delete',
          () => deleteUser(api(), account.id),
          (r: DeleteResult) =>
            r.transferredToAdminName
              ? `حُذف المستخدم. نُقل ${formatNumber(r.transferredDataFiles)} ملف بيانات و${formatNumber(r.transferredCheckFiles)} ملف تشييك إلى ${r.transferredToAdminName}.`
              : 'حُذف المستخدم.',
          onClose,
        );
    });

  let body;
  if (view === 'edit') body = <AccountForm kind={kind} account={account} onDone={back} />;
  else if (view === 'subscription') body = <SubscriptionPanel kind={kind} account={account} onDone={back} />;
  else if (view === 'group')
    body = (
      <LookupPanel
        kind="groups"
        onCancel={back}
        onPick={(g) => void run('group', () => assignGroup(api(), account.id, g.id), `تم نقل المستخدم إلى «${g.name}».`, () => (setGroupName(g.name), back()))}
      />
    );
  else if (view === 'limit') body = <RowLimitPanel current={user?.maxDataFileRows ?? null} onSave={(v) => setUserRowLimit(api(), account.id, v)} onDone={back} />;
  else
    body = (
      <View style={{ gap: spacing.md }}>
        <PersonHero name={account.fullName} email={account.email} active={active}>
          <Badge text={active ? 'نشط' : 'موقوف'} tone={active ? 'success' : 'danger'} />
        </PersonHero>
        <DetailsBox>
          <Field label="أُنشئ" value={formatDate(account.createdAt)} />
          <Field label="الاشتراك" value={subscriptionText(account.subscriptionExpiresAt, new Date())} />
          {admin ? <Field label="المجموعة التي يديرها" value={admin.administeredGroupName ?? 'بلا مجموعة'} /> : null}
          {user ? (
            <>
              <Field label="المجموعة" value={groupName ?? 'بدون مجموعة'} />
              <Field label="حد صفوف البيانات" value={rowLimitText(user.maxDataFileRows)} />
              <Field
                label="الصلاحيات"
                value={(Object.keys(user.permissions) as (keyof UserRow['permissions'])[]).filter((k) => user.permissions[k]).map((k) => PERMISSION_INFO[k].label).join('، ') || 'لا شيء'}
              />
            </>
          ) : null}
        </DetailsBox>
        <ListHeading title="الميزات" />
        <DetailsBox>
          <LabeledSwitch label="التسجيل" value={features.canRecord} onChange={(v) => changeFeature('canRecord', v)} />
          <Divider />
          <LabeledSwitch label="التشييك" value={features.canCheck} onChange={(v) => changeFeature('canCheck', v)} />
        </DetailsBox>
        <ActionBar
          actions={[
            { label: 'تعديل البيانات', icon: 'account-edit-outline', tone: 'info', onPress: () => setView('edit') },
            { label: 'الاشتراك', icon: 'calendar-clock', tone: 'warning', onPress: () => setView('subscription') },
            user && { label: groupName ? 'نقل إلى مجموعة' : 'تعيين مجموعة', icon: 'account-group-outline', tone: 'teal', onPress: () => setView('group') },
            Boolean(user && groupName) && { label: 'إزالة من المجموعة', icon: 'account-remove-outline', tone: 'danger', loading: busy === 'group', onPress: leaveGroup },
            user && !groupName && { label: 'حد صفوف البيانات', icon: 'database-cog-outline', onPress: () => setView('limit') },
            { label: 'إعادة تعيين الجهاز', icon: 'cellphone-remove', tone: 'violet', loading: busy === 'reset', onPress: reset },
          ]}
        />
        {user && groupName ? (
          <AppText variant="caption" color="textMuted">
            حد صفوف البيانات يُحدد على مستوى المجموعة.
          </AppText>
        ) : null}
        <Button label={active ? 'إيقاف الحساب' : 'تفعيل الحساب'} icon={active ? 'pause-circle-outline' : 'play-circle-outline'} variant={active ? 'secondary' : 'primary'} onPress={toggle} loading={busy === 'toggle'} fullWidth />
        {user ? <Button label="حذف المستخدم" icon="trash-can-outline" variant="danger" onPress={remove} loading={busy === 'delete'} fullWidth /> : null}
      </View>
    );

  return (
    <Sheet visible title={view === 'details' ? (kind === 'admins' ? 'حساب المشرف' : 'حساب المستخدم') : account.fullName} icon="account-cog-outline" onClose={onClose}>
      {body}
    </Sheet>
  );
}
