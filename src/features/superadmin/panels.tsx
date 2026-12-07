// Pieces the super admin screens share (contract 13): the lookup picker, the subscription panel,
// the account form, the data row limit, and a small runner that shows success or the server's error.
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Banner, Button, Card, Choices, DetailsBox, Divider, LabeledSwitch, LoadingState, SearchBox, SectionHeader, SelectRow, TextField, type IconName, useToast } from '@/components/ui';
import { PermissionCard } from '@/features/account/PermissionCard';
import { formatDateTime } from '@/lib/format';
import { useTheme, type Tone } from '@/theme';

import { setSubscription, type AccountKind } from './api';
import { refreshAll, useLookup } from './queries';
import { exactDateProblem, QUICK_MONTHS, rowLimitFrom, subscriptionPreview, subscriptionText, type Lookup, type LookupKind } from './rules';

/** Runs an action, says `done` (or the server's error), and reads every list again. */
export function useRun() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async <T,>(key: string, action: () => Promise<T>, done: string | ((result: T) => string), after?: (result: T) => void) => {
    setBusy(key);
    try {
      const result = await action();
      toast.show(typeof done === 'string' ? done : done(result), 'success');
      void refreshAll(queryClient);
      after?.(result);
      return true;
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

/** Search-as-you-type over `GET /api/LookUp/{kind}`; a row picks. */
export function LookupPanel({ kind, onPick, onCancel }: { kind: LookupKind; onPick: (item: Lookup) => void; onCancel: () => void }) {
  const { spacing } = useTheme();
  const [term, setTerm] = useState('');
  const items = useLookup(kind, term);
  return (
    <View style={{ gap: spacing.sm }}>
      <SearchBox placeholder="ابحث بالاسم" onSearch={setTerm} delayMs={250} />
      {items.isPending ? (
        <LoadingState />
      ) : items.isError ? (
        <Banner tone="danger" message={items.error.message} />
      ) : items.data.length ? (
        <View style={{ gap: spacing.xs }}>
          {items.data.map((item) => (
            <SelectRow key={item.id} role="button" label={item.name} icon={kind === 'groups' ? 'account-group-outline' : 'account-outline'} selected={false} onPress={() => onPick(item)} />
          ))}
        </View>
      ) : (
        <AppText color="textMuted">لا توجد نتائج.</AppText>
      )}
      <Button label="رجوع" variant="ghost" onPress={onCancel} fullWidth />
    </View>
  );
}

type Mode = 'months' | 'date' | 'unlimited';
const pad = (n: number) => String(n).padStart(2, '0');

/** The subscription (contract 13): quick months with a preview, an exact date and time, or unlimited. */
export function SubscriptionPanel({
  kind,
  account,
  onDone,
}: {
  kind: AccountKind;
  account: { id: string; subscriptionExpiresAt: string | null };
  onDone: () => void;
}) {
  const { spacing } = useTheme();
  const { busy, run } = useRun();
  const now = new Date();
  const [mode, setMode] = useState<Mode>('months');
  const [months, setMonths] = useState(1);
  const tomorrow = new Date(now.getTime() + 86_400_000);
  const [date, setDate] = useState(`${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`);
  const [time, setTime] = useState('23:59');
  const [problem, setProblem] = useState<string | null>(null);

  const save = () => {
    let body: { months: number } | { expiresAt: string } | { unlimited: true };
    if (mode === 'months') body = { months };
    else if (mode === 'unlimited') body = { unlimited: true };
    else {
      const d = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(date.trim());
      const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
      const at = d && t ? new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2])) : null;
      if (!at || Number.isNaN(at.getTime())) return setProblem('اكتب التاريخ والوقت بالشكل 2027-01-31 و 23:59.');
      const invalid = exactDateProblem(at, new Date());
      if (invalid) return setProblem(invalid);
      body = { expiresAt: at.toISOString() };
    }
    setProblem(null);
    void run('subscription', () => setSubscription(api(), kind, account.id, body), 'تم تحديث الاشتراك.', onDone);
  };

  return (
    <View style={{ gap: spacing.md }}>
      <SectionHeader plain title={`الحالي: ${subscriptionText(account.subscriptionExpiresAt, now)}`} icon="calendar-clock" tone="warning" />
      <Choices
        role="radio"
        options={[
          ['months', 'شهور'],
          ['date', 'تاريخ محدد'],
          ['unlimited', 'غير محدود'],
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === 'months' ? (
        <>
          <Choices role="radio" options={QUICK_MONTHS.map((n) => [n, `+${n} شهر`] as const)} value={months} onChange={setMonths} />
          <DetailsBox>
            <AppText weight="bold" color="primary">{`الانتهاء الجديد: ${formatDateTime(subscriptionPreview(account.subscriptionExpiresAt, months, now))}`}</AppText>
            <AppText variant="caption" color="textMuted">
              يمتد من تاريخ الانتهاء الحالي إن كان سارياً، وإلا من الآن.
            </AppText>
          </DetailsBox>
        </>
      ) : mode === 'date' ? (
        <>
          <TextField label="التاريخ (سنة-شهر-يوم)" icon="calendar" value={date} onChangeText={setDate} ltr keyboardType="numbers-and-punctuation" />
          <TextField label="الوقت (ساعة:دقيقة)" icon="clock-outline" value={time} onChangeText={setTime} ltr keyboardType="numbers-and-punctuation" />
        </>
      ) : (
        <AppText color="textMuted">يبقى الحساب يعمل بلا تاريخ انتهاء.</AppText>
      )}
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <Button label="حفظ الاشتراك" icon="check" onPress={save} loading={busy === 'subscription'} fullWidth />
      <Button label="رجوع" variant="ghost" onPress={onDone} fullWidth />
    </View>
  );
}

/** A data row limit: a whole number ≥ 0, or unlimited. */
export function RowLimitPanel({ current, onSave, onDone }: { current: number | null; onSave: (value: number | null) => Promise<unknown>; onDone: () => void }) {
  const { spacing } = useTheme();
  const { busy, run } = useRun();
  const [unlimited, setUnlimited] = useState(current === null);
  const [text, setText] = useState(current === null ? '' : String(current));
  const [problem, setProblem] = useState<string | null>(null);
  const save = () => {
    const result = rowLimitFrom(text, unlimited);
    if ('problem' in result) return setProblem(result.problem);
    setProblem(null);
    void run('limit', () => onSave(result.value), 'تم تحديث الحد.', onDone);
  };
  return (
    <View style={{ gap: spacing.md }}>
      <LabeledSwitch label="بلا حد" value={unlimited} onChange={setUnlimited} />
      {!unlimited ? <TextField label="الحد الأقصى للصفوف" value={text} onChangeText={setText} keyboardType="number-pad" ltr /> : null}
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <Button label="حفظ الحد" icon="check" onPress={save} loading={busy === 'limit'} fullWidth />
      <Button label="رجوع" variant="ghost" onPress={onDone} fullWidth />
    </View>
  );
}

export type Perms = { canManageCheckFiles: boolean; canUploadDataFiles: boolean; canSort: boolean };
export const NO_PERMS: Perms = { canManageCheckFiles: false, canUploadDataFiles: false, canSort: false };

export function PermissionSwitches({ value, onChange }: { value: Perms; onChange: (v: Perms) => void }) {
  return (
    <>
      {(Object.keys(NO_PERMS) as (keyof Perms)[]).map((k) => (
        <PermissionCard key={k} permission={k} on={value[k]} onChange={(v) => onChange({ ...value, [k]: v })} />
      ))}
    </>
  );
}

/** A labelled card section. */
export function Section({ title, icon, tone, children }: { title: string; icon: IconName; tone?: Tone; children: ReactNode }) {
  return (
    <Card>
      <SectionHeader title={title} icon={icon} tone={tone} />
      <Divider />
      {children}
    </Card>
  );
}
