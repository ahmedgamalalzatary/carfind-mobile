// Pieces the super admin's sheets share (contract 13): saving with the problem shown inside the sheet, the group
// picker, the data row limit, and the three permissions.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { Banner, Button, Chip, DetailsBox, ErrorState, Field, LabeledSwitch, LoadingState, TextField, type IconName, useToast } from '@/components/ui';
import { PermissionCard } from '@/features/account/PermissionCard';
import { formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { setGroupRowLimit, setUserRowLimit, type FilesScope } from './api';
import { PickList } from './PickList';
import { refreshAll, useGroups } from './queries';
import { rowLimitFrom, rowLimitText, type GroupPick } from './rules';

/**
 * Saves from inside a sheet: what goes wrong is said there (a message would be behind it); when done, `after`
 * closes the sheet, then the message shows and every list is read again.
 */
export function useSave() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async <T,>(action: () => Promise<T>, done: string | ((result: T) => string) | null, after?: () => void): Promise<boolean> => {
    setProblem(null);
    setBusy(true);
    try {
      const result = await action();
      after?.();
      if (done) toast.show(typeof done === 'string' ? done : done(result), 'success', 'إدارة النظام');
      void refreshAll(queryClient);
      return true;
    } catch (error) {
      setProblem(toApiError(error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, problem, setProblem, save };
}

/** The groups to put someone in. The one they are in is shown but cannot be picked, nor a disabled one: the server refuses it. */
export function GroupPicker({ current, picked, onPick }: { current?: string | null; picked: string | null; onPick: (group: GroupPick) => void }) {
  const groups = useGroups();
  if (groups.isPending) return <LoadingState label="جارٍ تحميل المجموعات" />;
  if (groups.isError) return <ErrorState message={groups.error.message} onRetry={() => void groups.refetch()} />;
  const items = groups.data
    .map((g) => ({
      id: g.id,
      name: g.name,
      note: g.id === current ? 'مجموعته الحالية' : g.isActive ? `${formatNumber(g.membersCount)} عضو` : 'مجموعة معطلة',
      disabled: g.id === current || !g.isActive,
    }))
    .sort((a, b) => Number(a.disabled) - Number(b.disabled));
  return <PickList items={items} picked={picked} onPick={onPick} icon="account-group-outline" empty="لا توجد مجموعات بعد." />;
}

const ROW_PRESETS = [50_000, 100_000, 250_000, 500_000, 1_000_000];

/** The most data rows a group, or an account outside any group, may keep: a whole number ≥ 0, or no limit. */
export function RowLimitPanel({ scope, current, onDone }: { scope: FilesScope; current: number | null; onDone: () => void }) {
  const { spacing } = useTheme();
  const { busy, problem, setProblem, save } = useSave();
  const [unlimited, setUnlimited] = useState(current === null);
  const [text, setText] = useState(current === null ? '' : String(current));

  const submit = () => {
    const result = rowLimitFrom(text, unlimited);
    if ('problem' in result) return setProblem(result.problem);
    const set = scope.kind === 'groups' ? setGroupRowLimit : setUserRowLimit;
    void save(() => set(api(), scope.id, result.value), 'تم تحديث الحد.', onDone);
  };

  return (
    <>
      <DetailsBox>
        <Field label="الحد الحالي:" value={rowLimitText(current)} color={current === null ? 'success' : 'teal'} />
      </DetailsBox>
      <DetailsBox>
        <LabeledSwitch label="بلا حد" hint="السماح برفع الصفوف بدون سقف أقصى" value={unlimited} onChange={setUnlimited} disabled={busy} />
      </DetailsBox>
      {unlimited ? null : (
        <>
          <TextField label="الحد الأقصى للصفوف" icon="numeric" value={text} onChangeText={setText} keyboardType="number-pad" placeholder="500000" ltr editable={!busy} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {ROW_PRESETS.map((n) => (
              <Chip key={n} role="radio" tone="teal" label={formatNumber(n)} accessibilityLabel={`${formatNumber(n)} صف`} selected={text.trim() === String(n)} onPress={() => setText(String(n))} />
            ))}
          </View>
        </>
      )}
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <SheetButtons label="حفظ الحد" icon="content-save" variant="teal" busy={busy} onSave={submit} onCancel={onDone} />
    </>
  );
}

/** The foot of a form in a sheet: a quiet cancel, and the wider save. */
export function SheetButtons({
  label,
  icon,
  variant = 'primary',
  cancelLabel = 'إلغاء',
  busy,
  disabled,
  onSave,
  onCancel,
}: {
  label: string;
  icon: IconName;
  variant?: 'primary' | 'teal' | 'warning';
  cancelLabel?: string;
  busy: boolean;
  disabled?: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      <Button label={cancelLabel} variant="quiet" onPress={onCancel} disabled={busy} style={{ flex: 1, paddingHorizontal: spacing.sm }} />
      <Button label={label} icon={icon} variant={variant} onPress={onSave} loading={busy} disabled={disabled} style={{ flex: 2, paddingHorizontal: spacing.sm }} />
    </View>
  );
}

export type Perms = { canManageCheckFiles: boolean; canUploadDataFiles: boolean; canSort: boolean };
export const NO_PERMS: Perms = { canManageCheckFiles: false, canUploadDataFiles: false, canSort: false };
/** Someone who was an admin keeps what they could do, unless told otherwise. */
export const ALL_PERMS: Perms = { canManageCheckFiles: true, canUploadDataFiles: true, canSort: true };

export function PermissionSwitches({ value, onChange }: { value: Perms; onChange: (v: Perms) => void }) {
  return (
    <>
      {(Object.keys(NO_PERMS) as (keyof Perms)[]).map((k) => (
        <PermissionCard key={k} permission={k} on={value[k]} onChange={(v) => onChange({ ...value, [k]: v })} />
      ))}
    </>
  );
}
