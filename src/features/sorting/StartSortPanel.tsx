// Start a sort (contract 8.3): the filter type, then one of three sources: a referral file, pasted
// plates, or the active check file. Preconditions are said plainly first.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Badge, Banner, Button, Card, CheckMark, Chip, Divider, Icon, LoadingState, SectionHeader, TextField, type IconName, useToast } from '@/components/ui';
import { hasPermission, PERMISSION_INFO } from '@/features/account/permissions';
import { useMyPermissions } from '@/features/auth/queries';
import { useCheckFiles, useDataFiles } from '@/features/files/queries';
import { activeCheckFile } from '@/features/files/rules';
import { formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { pasteReferralJob, sortActiveCheckFile } from './api';
import { refreshJobs } from './queries';
import { ReferralFileSection } from './ReferralFileSection';
import { FILTER_TYPES, parsePastedPlates, type FilterType } from './rules';
import { useIncomingFile, useSortingStore } from './store';

type Source = 'file' | 'paste' | 'checkFile';

const SOURCES: { value: Source; label: string; icon: IconName }[] = [
  { value: 'file', label: 'ملف إحالة', icon: 'file-excel-outline' },
  { value: 'paste', label: 'لصق لوحات', icon: 'content-paste' },
  { value: 'checkFile', label: 'ملف التشييك', icon: 'file-check-outline' },
];

export const NO_DATA_FILES = 'لا توجد ملفات بيانات للفرز عليها. ارفع ملف بيانات من «ملفات البيانات» أولاً.';

/** One of the two ways to sort, as a big card: its icon, name and what it does. */
function FilterCard({ value, label, about, selected, onPress }: { value: FilterType; label: string; about: string; selected: boolean; onPress: () => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      accessibilityHint={about}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 2,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : colors.inset,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Icon name={value === 'New' ? 'lightning-bolt' : 'layers'} size={26} color={selected ? 'primary' : 'textMuted'} />
        <CheckMark checked={selected} round />
      </View>
      <AppText weight="bold" color={selected ? 'primary' : 'text'}>
        {label}
      </AppText>
      <AppText variant="caption" color="textMuted">
        {about}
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

  const started = (jobId: string) => {
    useSortingStore.getState().watch(jobId);
    void refreshJobs(queryClient);
    toast.show('بدأ الفرز. تظهر النتيجة في «آخر عملية فرز» عند اكتماله.', 'info');
  };

  if (permissions.isPending) return <LoadingState />;
  const canSort = hasPermission(permissions.data, 'canSort');
  const noDataFiles = dataFiles.isSuccess && dataFiles.data.items.length === 0;

  return (
    <View style={{ gap: spacing.md }}>
      {!canSort ? (
        <Banner tone="warning" message={PERMISSION_INFO.canSort.denied} />
      ) : (
        <>
          {noDataFiles ? <Banner tone="warning" message={NO_DATA_FILES} /> : null}
          <Card>
            <SectionHeader title="نوع الفرز والمطابقة" icon="tune-variant" tone="info" />
            <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: spacing.sm }}>
              {FILTER_TYPES.map((f) => (
                <FilterCard key={f.value} value={f.value} label={f.label} about={f.about} selected={filterType === f.value} onPress={() => setFilterType(f.value)} />
              ))}
            </View>
          </Card>
          <Card>
            <SectionHeader title="بدء فرز جديد" subtitle="اختر مصدر اللوحات" icon="filter-plus-outline" />
            <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {SOURCES.map((s) => (
                <View key={s.value} style={{ flexGrow: 1, flexBasis: '45%' }}>
                  <Chip role="tab" label={s.label} icon={s.icon} selected={source === s.value} onPress={() => setSource(s.value)} />
                </View>
              ))}
            </View>
            <Divider />
            {source === 'file' ? <ReferralFileSection filterType={filterType} onStarted={started} onTakeIncoming={() => setSource('file')} /> : null}
            {source === 'paste' ? <PasteSection filterType={filterType} onStarted={started} /> : null}
            {source === 'checkFile' ? <CheckFileSection onStarted={started} /> : null}
          </Card>
        </>
      )}
    </View>
  );
}

type Started = (jobId: string) => void;

function useStart(onStarted: Started) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = async (start: () => Promise<string>) => {
    setBusy(true);
    setProblem(null);
    try {
      onStarted(await start());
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
  const { spacing } = useTheme();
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
      <Badge text={`تم التعرف على ${formatNumber(parsed.plates.length)} لوحة`} tone={parsed.plates.length ? 'success' : 'default'} icon="card-text-outline" />
      {parsed.plates.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {parsed.plates.slice(0, 20).map((p) => (
            <Badge key={p} text={p} />
          ))}
          {parsed.plates.length > 20 ? <AppText variant="caption" color="textMuted">{`و${formatNumber(parsed.plates.length - 20)} غيرها`}</AppText> : null}
        </View>
      ) : null}
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <Button
        label="بدء الفرز"
        icon="filter-check-outline"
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
        <SectionHeader title={active.fileName} subtitle="ملف التشييك النشط" icon="file-check-outline" tone="success" />
      ) : checkFiles.isSuccess ? (
        <Banner tone="warning" message="لا يوجد ملف تشييك نشط. فعّل ملفاً من «ملفات التشييك» أولاً." />
      ) : null}
      <AppText variant="caption" color="textMuted">
        تُفرز كل لوحات ملف التشييك النشط على ملفات البيانات.
      </AppText>
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <Button label="فرز ملف التشييك النشط" icon="filter-check-outline" onPress={() => void run(() => sortActiveCheckFile(api()))} loading={busy} disabled={!active} fullWidth />
    </View>
  );
}
