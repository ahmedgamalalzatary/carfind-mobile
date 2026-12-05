// One member (contract 11): edit name and email, the three permissions, the data files they may
// sort against, their matched plates, reset device and remove from the group.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Banner, Button, ErrorState, LabeledSwitch, LoadingState, SearchBox, Sheet, TextField, useConfirm, useToast } from '@/components/ui';
import { PERMISSION_INFO } from '@/features/account/permissions';
import { useDataFiles } from '@/features/files/queries';
import { useTheme } from '@/theme';

import { memberDataFiles, memberDetail, removeFromGroup, resetMemberDevice, setMemberDataFiles, updateMember, updateMemberPermissions } from './api';
import { filterDataFiles, MEMBER_PERMISSIONS, memberProblem, type Member, type MemberPermissions } from './rules';
import { teamKeys } from './queries';

export function MemberSheet({ member, onClose }: { member: Member; onClose: () => void }) {
  const [files, setFiles] = useState(false);
  const detail = useQuery({
    queryKey: teamKeys.member(member.id),
    queryFn: ({ signal }) => memberDetail(api(), member.id, signal),
    placeholderData: member,
  });
  const m = detail.data ?? member;

  return (
    <Sheet visible title={files ? `ملفات الفرز لـ ${m.fullName}` : m.fullName} onClose={onClose}>
      <ScrollView style={{ maxHeight: 560 }} keyboardShouldPersistTaps="handled">
        {detail.isError ? (
          <ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} />
        ) : files ? (
          <DataFilesPanel member={m} onDone={() => setFiles(false)} />
        ) : (
          <MemberPanel member={m} onFiles={() => setFiles(true)} onClose={onClose} />
        )}
      </ScrollView>
    </Sheet>
  );
}

function MemberPanel({ member: m, onFiles, onClose }: { member: Member; onFiles: () => void; onClose: () => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ fullName: m.fullName, email: m.email });
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<MemberPermissions>(m.permissions);

  const refresh = () => queryClient.invalidateQueries({ queryKey: teamKeys.all });

  const save = async () => {
    const invalid = memberProblem(form);
    setProblem(invalid);
    if (invalid) return;
    setBusy('save');
    try {
      await updateMember(api(), m.id, { fullName: form.fullName.trim(), email: form.email.trim() });
      toast.show('تم حفظ بيانات العضو.', 'success');
      void refresh();
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (key: keyof MemberPermissions, value: boolean) => {
    const before = permissions;
    const next = { ...permissions, [key]: value };
    setPermissions(next);
    try {
      await updateMemberPermissions(api(), m.id, next);
      toast.show('تم تحديث الصلاحيات.', 'success');
      void refresh();
    } catch (error) {
      setPermissions(before);
      toast.show(toApiError(error).message, 'error');
    }
  };

  const act = (key: string, action: () => Promise<unknown>, done: string, after?: () => void) => async () => {
    setBusy(key);
    try {
      await action();
      toast.show(done, 'success');
      void refresh();
      after?.();
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const resetDevice = () =>
    void confirm({
      title: 'إعادة تعيين الجهاز؟',
      message: `يُفك ربط حساب ${m.fullName} بهاتفه الحالي، ويربط العضو هاتفه الجديد عند تسجيل الدخول القادم.`,
      confirmLabel: 'إعادة التعيين',
    }).then((yes) => (yes ? act('reset', () => resetMemberDevice(api(), m.id), 'تمت إعادة تعيين الجهاز.')() : undefined));

  const remove = () =>
    void confirm({
      title: 'إزالة العضو من المجموعة؟',
      message: `يخرج ${m.fullName} من مجموعتك ولا يرى ملفاتها بعد ذلك.`,
      confirmLabel: 'إزالة',
      destructive: true,
    }).then((yes) => (yes ? act('remove', () => removeFromGroup(api(), m.id), 'أُزيل العضو من المجموعة.', onClose)() : undefined));

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.sm }}>
        <AppText weight="bold">البيانات</AppText>
        <TextField label="الاسم" value={form.fullName} onChangeText={(fullName) => setForm((f) => ({ ...f, fullName }))} maxLength={150} />
        <TextField
          label="البريد الإلكتروني"
          value={form.email}
          onChangeText={(email) => setForm((f) => ({ ...f, email }))}
          keyboardType="email-address"
          autoCapitalize="none"
          ltr
        />
        {problem ? <Banner tone="danger" message={problem} /> : null}
        <Button label="حفظ البيانات" onPress={() => void save()} loading={busy === 'save'} fullWidth />
      </View>
      <View style={{ gap: spacing.sm }}>
        <AppText weight="bold">الصلاحيات</AppText>
        {MEMBER_PERMISSIONS.map((k) => (
          <View key={k}>
            <LabeledSwitch label={PERMISSION_INFO[k].label} value={permissions[k]} onChange={(v) => void toggle(k, v)} />
            <AppText variant="caption" color="textMuted">
              {PERMISSION_INFO[k].explains}
            </AppText>
          </View>
        ))}
      </View>
      <Button label="ملفات الفرز" variant="secondary" onPress={onFiles} fullWidth />
      <Button
        label="اللوحات المطابقة"
        variant="secondary"
        onPress={() => router.push({ pathname: '/matched-plates', params: { userId: m.id, name: m.fullName } })}
        fullWidth
      />
      <Button label="إعادة تعيين الجهاز" variant="secondary" onPress={resetDevice} loading={busy === 'reset'} fullWidth />
      <Button label="إزالة من المجموعة" variant="danger" onPress={remove} loading={busy === 'remove'} fullWidth />
    </View>
  );
}

function DataFilesPanel({ member, onDone }: { member: Member; onDone: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const files = useDataFiles();
  const granted = useQuery({ queryKey: teamKeys.dataFiles(member.id), queryFn: ({ signal }) => memberDataFiles(api(), member.id, signal) });
  const [picked, setPicked] = useState<string[] | null>(null);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  if (files.isPending || granted.isPending) return <LoadingState />;
  if (files.isError) return <ErrorState message={files.error.message} onRetry={() => void files.refetch()} />;
  if (granted.isError) return <ErrorState message={granted.error.message} onRetry={() => void granted.refetch()} />;

  const selected = picked ?? granted.data.map((g) => g.dataFileId);
  const shown = filterDataFiles(files.data.items, search);
  const toggle = (id: string) => setPicked(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const shownIds = shown.map((f) => f.id);

  const save = async () => {
    setBusy(true);
    try {
      // Keep the server's order of files.
      const ids = files.data.items.map((f) => f.id).filter((id) => selected.includes(id));
      await setMemberDataFiles(api(), member.id, ids);
      void queryClient.invalidateQueries({ queryKey: teamKeys.dataFiles(member.id) });
      toast.show('تم حفظ ملفات الفرز.', 'success');
      onDone();
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      {!member.permissions.canSort ? (
        <Banner tone="warning" message="صلاحية الفرز مغلقة لهذا العضو؛ لن تُستخدم هذه الملفات حتى تفعّلها." />
      ) : null}
      {!selected.length ? <Banner tone="info" message="بدون أي ملف لا يستطيع العضو الفرز." /> : null}
      <SearchBox placeholder="بحث باسم الملف" onSearch={setSearch} delayMs={0} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="تحديد الكل" size="sm" variant="secondary" onPress={() => setPicked([...new Set([...selected, ...shownIds])])} />
        <Button label="إلغاء الكل" size="sm" variant="secondary" onPress={() => setPicked(selected.filter((id) => !shownIds.includes(id)))} />
      </View>
      {shown.length ? (
        shown.map((f) => {
          const checked = selected.includes(f.id);
          return (
            <Pressable
              key={f.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              accessibilityLabel={f.fileName}
              onPress={() => toggle(f.id)}
              style={{
                padding: spacing.sm,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: checked ? colors.primary : colors.border,
                backgroundColor: checked ? colors.primarySoft : colors.surface,
              }}
            >
              <AppText weight={checked ? 'bold' : undefined} color={checked ? 'primary' : 'text'}>
                {`${checked ? '✓ ' : ''}${f.fileName}`}
              </AppText>
            </Pressable>
          );
        })
      ) : (
        <AppText color="textMuted">لا توجد ملفات بيانات.</AppText>
      )}
      <Button label="حفظ الملفات" onPress={() => void save()} loading={busy} fullWidth />
      <Button label="رجوع" variant="ghost" onPress={onDone} disabled={busy} fullWidth />
    </View>
  );
}
