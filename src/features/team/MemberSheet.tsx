// One member (contract 11), the first app's sheets: the details with every action, the name and email, the three
// permissions, and the data files they may sort against. It is one sheet that changes its content: iOS shows one
// popup at a time. What is saved closes it, as a message would be hidden behind it; a problem is said inside.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Avatar, Badge, Banner, Button, DetailsBox, EmptyState, ErrorState, Field, LoadingState, SearchBox, SelectRow, Sheet, TextField, useToast, type IconName } from '@/components/ui';
import { PermissionCard } from '@/features/account/PermissionCard';
import { useDataFiles } from '@/features/files/queries';
import { formatDateTime, formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useTheme, type Tone } from '@/theme';

import { memberDataFiles, memberDetail, setMemberDataFiles, updateMember, updateMemberPermissions } from './api';
import { teamKeys } from './queries';
import { filterDataFiles, MEMBER_PERMISSIONS, memberProblem, PERMISSION_SHORT, type Member, type MemberPermissions } from './rules';

export type MemberView = 'details' | 'edit' | 'permissions' | 'files';

const HEADS: Record<MemberView, { title: string; icon: IconName; tone: Tone }> = {
  details: { title: 'بيانات الباحث', icon: 'account', tone: 'primary' },
  edit: { title: 'تعديل بيانات الباحث', icon: 'account-cog', tone: 'info' },
  permissions: { title: 'صلاحيات الباحث الميداني', icon: 'shield-account', tone: 'primary' },
  files: { title: 'ملفات الفرز المصرح بها', icon: 'folder-account', tone: 'primary' },
};

/** Short lists need no search. */
const SEARCH_FROM = 4;

type Props = {
  member: Member;
  startAt: MemberView;
  onClose: () => void;
  onPlates: (member: Member) => void;
  onResetDevice: (member: Member) => void;
  onRemove: (member: Member) => void;
};

export function MemberSheet({ member, startAt, onClose, onPlates, onResetDevice, onRemove }: Props) {
  const [view, setView] = useState(startAt);
  const detail = useQuery({
    queryKey: teamKeys.member(member.id),
    queryFn: ({ signal }) => memberDetail(api(), member.id, signal),
    placeholderData: member,
  });
  const m = detail.data ?? member;
  const head = HEADS[view];
  /** Until the server has answered, a save could put back what another admin changed. */
  const fresh = detail.isSuccess && !detail.isPlaceholderData;

  let body: ReactNode;
  if (detail.isError) body = <ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} />;
  else if (view === 'edit') body = <EditView member={m} fresh={fresh} onClose={onClose} />;
  else if (view === 'permissions') body = <PermissionsView member={m} fresh={fresh} onFiles={() => setView('files')} onClose={onClose} />;
  else if (view === 'files') body = <FilesView member={m} onClose={onClose} />;
  else
    body = (
      <DetailsView
        member={m}
        onView={setView}
        onPlates={() => onPlates(m)}
        onResetDevice={() => onResetDevice(m)}
        onRemove={() => onRemove(m)}
      />
    );

  return (
    <Sheet visible scroll={view !== 'files' || detail.isError} title={head.title} subtitle={view === 'details' ? undefined : `الباحث: ${m.fullName}`} icon={head.icon} iconTone={head.tone} onClose={onClose}>
      {body}
    </Sheet>
  );
}

/** Saves, tells the lists, and closes with a message; or says what went wrong. */
function useSave() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async (action: () => Promise<unknown>, done: string, after: () => void) => {
    setProblem(null);
    setBusy(true);
    try {
      await action();
      void queryClient.invalidateQueries({ queryKey: teamKeys.all });
      after();
      toast.show(done, 'success', 'إدارة أعضاء الفريق');
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, problem, setProblem, save };
}

function DetailsView({ member: m, onView, onPlates, onResetDevice, onRemove }: { member: Member; onView: (view: MemberView) => void; onPlates: () => void; onResetDevice: () => void; onRemove: () => void }) {
  const { spacing } = useTheme();
  const half = { flex: 1, paddingHorizontal: spacing.sm };
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar active={m.isActive} size={52} />
        <View style={{ flex: 1 }}>
          <AppText variant="title" weight="bold">
            {m.fullName}
          </AppText>
          <AppText variant="label" color="textMuted" style={{ writingDirection: 'ltr', textAlign: 'right' }}>
            {m.email}
          </AppText>
        </View>
        <Badge text={m.isActive ? 'نشط' : 'موقوف'} tone={m.isActive ? 'primary' : 'danger'} />
      </View>
      <DetailsBox>
        <Field label="تاريخ الانضمام" value={formatDateTime(m.createdAt)} />
      </DetailsBox>
      <View style={{ gap: spacing.sm }}>
        <AppText variant="label" weight="bold">
          صلاحيات الباحث الميداني:
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {MEMBER_PERMISSIONS.map((k) => (
            <Badge key={k} text={PERMISSION_SHORT[k]} tone={m.permissions[k] ? 'primary' : 'danger'} icon={m.permissions[k] ? 'check-circle' : 'close-circle'} />
          ))}
        </View>
      </View>
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label="تعديل الصلاحيات" icon="tune" onPress={() => onView('permissions')} style={half} />
          <Button label="تعديل البيانات" icon="playlist-edit" variant="secondary" onPress={() => onView('edit')} style={half} />
        </View>
        <Button label="اللوحات المطابقة" icon="text-box-check" variant="teal" onPress={onPlates} fullWidth />
        <Button label="ملفات الفرز" icon="folder-account" variant="secondary" onPress={() => onView('files')} fullWidth />
        <Button label="إعادة تعيين الجهاز" icon="cellphone-remove" variant="secondary" onPress={onResetDevice} fullWidth />
        <Button label="إزالة من المجموعة" icon="account-remove" variant="dangerOutline" onPress={onRemove} fullWidth />
      </View>
    </>
  );
}

function EditView({ member: m, fresh, onClose }: { member: Member; fresh: boolean; onClose: () => void }) {
  const { spacing } = useTheme();
  const { busy, problem, setProblem, save } = useSave();
  const [draft, setDraft] = useState<{ fullName?: string; email?: string }>({});
  const form = { fullName: draft.fullName ?? m.fullName, email: draft.email ?? m.email };

  const submit = () => {
    const invalid = memberProblem(form);
    if (invalid) return setProblem(invalid);
    void save(() => updateMember(api(), m.id, { fullName: form.fullName.trim(), email: form.email.trim() }), 'تم حفظ بيانات العضو.', onClose);
  };

  return (
    <>
      <TextField label="الاسم الكامل" icon="badge-account-horizontal" value={form.fullName} onChangeText={(fullName) => setDraft((d) => ({ ...d, fullName }))} maxLength={150} editable={!busy} />
      <TextField
        label="البريد الإلكتروني"
        icon="email"
        value={form.email}
        onChangeText={(email) => setDraft((d) => ({ ...d, email }))}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        ltr
        editable={!busy}
      />
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="إلغاء" variant="quiet" onPress={onClose} disabled={busy} style={{ flex: 1 }} />
        <Button label="حفظ التعديلات" icon="content-save" onPress={submit} loading={busy} disabled={!fresh} style={{ flex: 2 }} />
      </View>
    </>
  );
}

function PermissionsView({ member: m, fresh, onFiles, onClose }: { member: Member; fresh: boolean; onFiles: () => void; onClose: () => void }) {
  const { spacing } = useTheme();
  const { busy, problem, save } = useSave();
  const [draft, setDraft] = useState<Partial<MemberPermissions>>({});
  const permissions: MemberPermissions = { ...m.permissions, ...draft };
  const on = MEMBER_PERMISSIONS.filter((k) => permissions[k]).length;
  const changed = MEMBER_PERMISSIONS.some((k) => permissions[k] !== m.permissions[k]);

  const submit = (after: () => void) => void save(() => updateMemberPermissions(api(), m.id, permissions), 'تم تحديث الصلاحيات.', after);

  return (
    <>
      <Banner
        tone={on ? 'success' : 'danger'}
        message={on === MEMBER_PERMISSIONS.length ? 'كل الصلاحيات مفعّلة لهذا الباحث' : on ? `${on} من ${MEMBER_PERMISSIONS.length} صلاحيات مفعّلة` : 'كل الصلاحيات متوقفة لهذا الباحث'}
      />
      {MEMBER_PERMISSIONS.map((k) => (
        <PermissionCard key={k} permission={k} on={permissions[k]} onChange={(v) => setDraft((d) => ({ ...d, [k]: v }))} />
      ))}
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <View style={{ gap: spacing.sm }}>
        {/* Moving on would lose what was switched, so it is saved first. */}
        <Button label="تخصيص ملفات الفرز" icon="folder-account" variant="secondary" onPress={() => (changed ? submit(onFiles) : onFiles())} disabled={busy || !fresh} fullWidth />
        <Button label="حفظ الصلاحيات" icon="check-circle" onPress={() => submit(onClose)} loading={busy} disabled={!fresh || !changed} fullWidth />
      </View>
    </>
  );
}

function FilesView({ member, onClose }: { member: Member; onClose: () => void }) {
  const { spacing } = useTheme();
  const files = useDataFiles();
  const granted = useQuery({ queryKey: teamKeys.dataFiles(member.id), queryFn: ({ signal }) => memberDataFiles(api(), member.id, signal) });
  const { busy, problem, save } = useSave();
  const [picked, setPicked] = useState<string[] | null>(null);
  const [search, setSearch] = useState('');

  if (files.isPending || granted.isPending) return <LoadingState label="جارٍ تحميل ملفات البيانات" />;
  // Never an empty list instead: saving it would take every file away.
  if (files.isError) return <ErrorState message={files.error.message} onRetry={() => void files.refetch()} />;
  if (granted.isError) return <ErrorState message={granted.error.message} onRetry={() => void granted.refetch()} />;

  const all = files.data.items;
  const allowed = picked ?? granted.data.map((g) => g.dataFileId);
  // In the server's order, and only files that still exist.
  const selected = all.map((f) => f.id).filter((id) => allowed.includes(id));
  const shown = filterDataFiles(all, search);
  const shownIds = shown.map((f) => f.id);
  const toggle = (id: string) => setPicked(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const pick = (ids: string[]) => {
    tick.selection();
    setPicked(ids);
  };

  return (
    <>
      {!member.permissions.canSort ? <Banner tone="warning" message="صلاحية الفرز مغلقة لهذا العضو؛ لن تُستخدم هذه الملفات حتى تفعّلها." /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs }}>
        <Badge text={`${formatNumber(selected.length)} من ${formatNumber(all.length)} ملف مصرح به`} tone={selected.length ? 'primary' : 'default'} />
        {all.length ? (
          <View style={{ flexDirection: 'row' }}>
            <Button label="تحديد الكل" icon="check-all" size="sm" variant="ghost" onPress={() => pick([...new Set([...selected, ...shownIds])])} />
            <Button label="إلغاء التحديد" size="sm" variant="quiet" onPress={() => pick(selected.filter((id) => !shownIds.includes(id)))} />
          </View>
        ) : null}
      </View>
      {all.length >= SEARCH_FROM ? <SearchBox placeholder="بحث في ملفات البيانات" onSearch={setSearch} delayMs={0} /> : null}
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: spacing.sm }} keyboardShouldPersistTaps="handled">
        {shown.length ? (
          shown.map((f) => (
            <SelectRow
              key={f.id}
              role="checkbox"
              label={f.fileName}
              subtitle={`${formatNumber(f.rowCount)} صف • ${formatDateTime(f.createdAt)}`}
              icon="table-large"
              selected={selected.includes(f.id)}
              onPress={() => toggle(f.id)}
            />
          ))
        ) : (
          <EmptyState icon="file-outline" title={all.length ? 'لا توجد ملفات تطابق البحث' : 'لا توجد ملفات بيانات في مجموعتك حالياً'} />
        )}
      </ScrollView>
      {all.length && !selected.length ? <Banner tone="info" message="بدون أي ملف لا يستطيع العضو الفرز." /> : null}
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <Button
        label={`حفظ ملفات الفرز (${formatNumber(selected.length)})`}
        icon="check-circle"
        onPress={() => void save(() => setMemberDataFiles(api(), member.id, selected), 'تم حفظ ملفات الفرز.', onClose)}
        loading={busy}
        disabled={!all.length}
        fullWidth
      />
    </>
  );
}
