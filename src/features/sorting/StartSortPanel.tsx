// Start a sort (contract 8.3): the filter type, then one of four sources: a referral file, pasted
// plates, the active check file, or a certificate batch. Preconditions are said plainly first.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Badge, Banner, Button, Card, LoadingState, TextField, useToast } from '@/components/ui';
import { hasPermission, PERMISSION_INFO } from '@/features/account/permissions';
import { useMyPermissions } from '@/features/auth/queries';
import { useCheckFiles, useDataFiles } from '@/features/files/queries';
import { activeCheckFile } from '@/features/files/rules';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { pasteReferralJob, sortActiveCheckFile, sortBatch } from './api';
import { refreshJobs, useBatches, useLatestBatch } from './queries';
import { ReferralFileSection } from './ReferralFileSection';
import { FILTER_TYPES, parsePastedPlates, type FilterType } from './rules';
import { useIncomingFile, useSortingStore } from './store';

type Source = 'file' | 'paste' | 'checkFile' | 'batch';

const SOURCES: { value: Source; label: string }[] = [
  { value: 'file', label: 'ملف إحالة' },
  { value: 'paste', label: 'لصق لوحات' },
  { value: 'checkFile', label: 'ملف التشييك' },
  { value: 'batch', label: 'دفعة شهادات' },
];

export const BATCH_WARNING = 'تحذير !! يرجى التأكد من الشهادة قبل السحب';
export const NO_DATA_FILES = 'لا توجد ملفات بيانات للفرز عليها. ارفع ملف بيانات من «ملفات البيانات» أولاً.';

function Option({ label, selected, onPress, role = 'radio' }: { label: string; selected: boolean; onPress: () => void; role?: 'radio' | 'tab' }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'tab' ? { selected } : { checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        flexGrow: 1,
        alignItems: 'center',
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : colors.surface,
      }}
    >
      <AppText variant="label" weight="bold" color={selected ? 'primary' : 'textMuted'}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function StartSortPanel() {
  const { spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const permissions = useMyPermissions();
  const dataFiles = useDataFiles();
  const incoming = useIncomingFile((s) => s.uri);
  const [filterType, setFilterType] = useState<FilterType>('New');
  const [chosen, setSource] = useState<Source>('file');
  // A file opened from another app shows the file source.
  const source = incoming ? 'file' : chosen;

  const started = (jobId: string, note?: string) => {
    useSortingStore.getState().watch(jobId);
    void refreshJobs(queryClient);
    toast.show(note ?? 'بدأ الفرز. تظهر النتيجة في «آخر عملية فرز» عند اكتماله.', 'info');
  };

  if (permissions.isPending) return <LoadingState />;
  const canSort = hasPermission(permissions.data, 'canSort');
  const noDataFiles = dataFiles.isSuccess && dataFiles.data.items.length === 0;

  return (
    <Card>
      <AppText variant="title" weight="bold">
        بدء فرز جديد
      </AppText>
      {!canSort ? (
        <Banner tone="warning" message={PERMISSION_INFO.canSort.denied} />
      ) : (
        <>
          {noDataFiles ? <Banner tone="warning" message={NO_DATA_FILES} /> : null}
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: spacing.sm }}>
            {FILTER_TYPES.map((f) => (
              <Option key={f.value} label={f.label} selected={filterType === f.value} onPress={() => setFilterType(f.value)} />
            ))}
          </View>
          <AppText variant="caption" color="textMuted">
            {FILTER_TYPES.find((f) => f.value === filterType)!.about}
          </AppText>
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {SOURCES.map((s) => (
              <Option key={s.value} role="tab" label={s.label} selected={source === s.value} onPress={() => setSource(s.value)} />
            ))}
          </View>
          {source === 'file' ? <ReferralFileSection filterType={filterType} onStarted={started} /> : null}
          {source === 'paste' ? <PasteSection filterType={filterType} onStarted={started} /> : null}
          {source === 'checkFile' ? <CheckFileSection onStarted={started} /> : null}
          {source === 'batch' ? <BatchSection filterType={filterType} onStarted={started} /> : null}
        </>
      )}
    </Card>
  );
}

type Started = (jobId: string, note?: string) => void;

function useStart(onStarted: Started) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = async (start: () => Promise<string | { jobId: string; note: string }>) => {
    setBusy(true);
    setProblem(null);
    try {
      const result = await start();
      if (typeof result === 'string') onStarted(result);
      else onStarted(result.jobId, result.note);
      return true;
    } catch (error) {
      setProblem(toApiError(error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, problem, run };
}

function PasteSection({ filterType, onStarted }: { filterType: FilterType; onStarted: Started }) {
  const { colors, radius, spacing } = useTheme();
  const [text, setText] = useState('');
  const { busy, problem, run } = useStart(onStarted);
  const parsed = parsePastedPlates(text);

  return (
    <View style={{ gap: spacing.sm }}>
      <TextField
        label="اللوحات"
        value={text}
        onChangeText={setText}
        multiline
        hint="لوحة في كل سطر، أو افصل بينها بفواصل."
        numberOfLines={5}
      />
      <AppText weight="bold">{`تم التعرف على ${formatNumber(parsed.plates.length)} لوحة`}</AppText>
      {parsed.plates.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {parsed.plates.slice(0, 20).map((p) => (
            <View
              key={p}
              style={{ paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border }}
            >
              <AppText variant="caption">{p}</AppText>
            </View>
          ))}
          {parsed.plates.length > 20 ? <AppText variant="caption" color="textMuted">{`و${formatNumber(parsed.plates.length - 20)} غيرها`}</AppText> : null}
        </View>
      ) : null}
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <Button
        label="بدء الفرز"
        onPress={() =>
          void run(() => pasteReferralJob(api(), parsed.text, filterType)).then((ok) => {
            if (ok) setText('');
          })
        }
        loading={busy}
        disabled={!parsed.plates.length}
        fullWidth
      />
    </View>
  );
}

function CheckFileSection({ onStarted }: { onStarted: Started }) {
  const { spacing } = useTheme();
  const checkFiles = useCheckFiles();
  const { busy, problem, run } = useStart(onStarted);
  const active = checkFiles.data ? activeCheckFile(checkFiles.data) : null;

  return (
    <View style={{ gap: spacing.sm }}>
      {checkFiles.isPending ? <LoadingState /> : null}
      {active ? (
        <AppText>{`ملف التشييك النشط: ${active.fileName}`}</AppText>
      ) : checkFiles.isSuccess ? (
        <Banner tone="warning" message="لا يوجد ملف تشييك نشط. فعّل ملفاً من «ملفات التشييك» أولاً." />
      ) : null}
      <AppText variant="caption" color="textMuted">
        تُفرز كل لوحات ملف التشييك النشط على ملفات البيانات.
      </AppText>
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <Button label="فرز ملف التشييك النشط" onPress={() => void run(() => sortActiveCheckFile(api()))} loading={busy} disabled={!active} fullWidth />
    </View>
  );
}

function BatchSection({ filterType, onStarted }: { filterType: FilterType; onStarted: Started }) {
  const { spacing } = useTheme();
  const latest = useLatestBatch(true);
  const [picking, setPicking] = useState(false);
  const batches = useBatches(picking);
  const [batchNo, setBatchNo] = useState<number | null>(null);
  const { busy, problem, run } = useStart(onStarted);

  const shown = batchNo === null ? latest.data : batches.data?.find((b) => b.batchNo === batchNo);

  const submit = () =>
    run(async () => {
      const result = await sortBatch(api(), batchNo, filterType);
      const skipped = result.skippedWithoutPlate + result.skippedFailed;
      const note =
        `أُرسلت ${formatNumber(result.platesSent)} لوحة من الدفعة ${result.batchNo}` +
        (result.duplicatePlates ? ` (${formatNumber(result.duplicatePlates)} مكررة)` : '') +
        (skipped ? `، وتُركت ${formatNumber(skipped)} شهادة بلا لوحة صالحة.` : '.');
      return { jobId: result.referralJobId, note };
    });

  return (
    <View style={{ gap: spacing.sm }}>
      <Banner tone="warning" message={BATCH_WARNING} />
      {latest.isPending ? (
        <LoadingState />
      ) : latest.isError ? (
        <Banner tone="danger" message={latest.error.message} />
      ) : !latest.data ? (
        <AppText color="textMuted">لا توجد دفعات شهادات بعد.</AppText>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            <Option label={`أحدث دفعة (${latest.data.batchNo})`} selected={batchNo === null} onPress={() => setBatchNo(null)} />
            <Option label="اختيار دفعة" selected={picking && batchNo !== null} onPress={() => setPicking(true)} />
          </View>
          {picking ? (
            batches.isPending ? (
              <LoadingState />
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                {(batches.data ?? []).map((b) => (
                  <Option key={b.batchNo} label={`دفعة ${b.batchNo}`} selected={batchNo === b.batchNo} onPress={() => setBatchNo(b.batchNo)} />
                ))}
              </View>
            )
          ) : null}
          {shown ? (
            <Card accessibilityLabel={`الدفعة ${shown.batchNo}`}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <AppText weight="bold">{`الدفعة ${shown.batchNo}`}</AppText>
                <Badge text={shown.isReady ? 'جاهزة' : 'قيد المعالجة'} tone={shown.isReady ? 'success' : 'warning'} />
              </View>
              <AppText color="textMuted">{formatDateTime(shown.createdAt)}</AppText>
              <AppText>{`${formatNumber(shown.total)} شهادة • ${formatNumber(shown.extracted)} مستخرجة • ${formatNumber(shown.pending)} متبقية`}</AppText>
              {!shown.isReady ? <AppText color="warning">الدفعة ما زالت قيد المعالجة؛ انتظر حتى تكتمل.</AppText> : null}
            </Card>
          ) : null}
          {problem ? <Banner tone="danger" message={problem} /> : null}
          <Button label="فرز الدفعة" onPress={() => void submit()} loading={busy} disabled={!shown || !shown.isReady} fullWidth />
        </>
      )}
    </View>
  );
}
