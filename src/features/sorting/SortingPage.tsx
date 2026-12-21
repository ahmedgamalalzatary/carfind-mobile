// The sorting page (contract 8), one long page as in the first app: the filter type stays at the top, then
// the data files, the data card, the check-file sort, the referral file, pasted plates and the latest
// result; the bar at the foot starts the sort and works on that result. The history is the second tab.
import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AvoidKeyboard, Banner, Choices, LoadingState, ThemedRefreshControl, useToast } from '@/components/ui';
import { hasPermission, PERMISSION_INFO } from '@/features/account/permissions';
import { useMyPermissions } from '@/features/auth/queries';
import { useExport } from '@/features/files/ExportSheet';
import { fileKeys, useDataFiles } from '@/features/files/queries';
import { exportFileName, MIME } from '@/lib/files';
import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import { exportJob } from './api';
import { DataPanel } from './DataPanel';
import { JobsHistory } from './JobsHistory';
import { LatestJobCard } from './LatestJobCard';
import { PasteCard } from './PasteCard';
import { refreshJobs, useLatestJob } from './queries';
import { ReferralFileCard } from './ReferralFileCard';
import { getResults, resultsCopyText } from './results';
import { FILTER_TYPES } from './rules';
import { CheckFileSort, FilterTypeCard, SortBar } from './SortCards';
import { useIncomingFile, useSortingStore } from './store';
import { useSortForm } from './useSortForm';

export const NO_DATA_FILES = 'لا توجد ملفات بيانات للفرز عليها. ارفع ملف بيانات من «الداتا» أولاً.';

export function SortingPage() {
  const { spacing } = useTheme();
  const [tab, setTab] = useState<'sort' | 'history'>('sort');
  const incoming = useIncomingFile((s) => s.uri);
  const running = useLatestJob().data?.status === 'Processing' ? 1 : 0;

  // A file opened from another app shows the sorting tab.
  useEffect(() => useIncomingFile.subscribe((s, before) => {
    if (s.uri && s.uri !== before.uri) {
      tick.medium();
      setTab('sort');
    }
  }), []);
  const shown = incoming ? 'sort' : tab;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm }}>
        <Choices
          role="tab"
          options={[
            ['sort', 'الفرز والإحالة', 'layers'],
            ['history', 'سجل وتاريخ الإحالات', 'history', running],
          ]}
          value={shown}
          onChange={setTab}
        />
      </View>
      {/* Kept alive under the history, so a picked file or pasted plates are still there on return. */}
      <View style={{ flex: 1, display: shown === 'sort' ? 'flex' : 'none' }}>
        <SortTab />
      </View>
      {shown === 'history' ? <JobsHistory /> : null}
    </View>
  );
}

function SortTab() {
  const { spacing } = useTheme();
  const toast = useToast();
  const startExport = useExport();
  const queryClient = useQueryClient();
  const permissions = useMyPermissions();
  const dataFiles = useDataFiles();
  const latest = useLatestJob();
  const hidden = useSortingStore((s) => s.hiddenJobId);
  const incoming = useIncomingFile((s) => s.uri);
  const form = useSortForm();
  const [copying, setCopying] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const fileCardY = useRef(0);

  const showFileCard = useCallback(() => scroll.current?.scrollTo({ y: Math.max(0, fileCardY.current - 8), animated: true }), []);
  useEffect(() => {
    if (!incoming) return undefined;
    // After the cards above have their height.
    const timer = setTimeout(showFileCard, 300);
    return () => clearTimeout(timer);
  }, [incoming, showFileCard]);

  if (permissions.isPending) return <LoadingState />;
  const canSort = hasPermission(permissions.data, 'canSort');
  const noDataFiles = dataFiles.isSuccess && dataFiles.data.items.length === 0;
  const job = latest.data && latest.data.id !== hidden ? latest.data : null;
  const filterLabel = FILTER_TYPES.find((f) => f.value === form.filterType)!.label;

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: fileKeys.dataFiles });
    void queryClient.invalidateQueries({ queryKey: fileKeys.checkFiles });
    void refreshJobs(queryClient);
  };

  const start = () => {
    if (form.file) return void form.startFile();
    if (form.plates.length) return void form.startPaste();
    toast.show('ارفع ملف الإحالة من البطاقة، أو الصق اللوحات في قسم «لصق اللوحات».', 'info');
    showFileCard();
  };

  const copy = async () => {
    if (copying) return;
    if (!job) {
      if (!form.plates.length) return toast.show('لا توجد نتائج حالية لنسخها.', 'info');
      await Clipboard.setStringAsync(form.plates.join('\n'));
      return toast.show(`تم نسخ اللوحات الملصقة (${formatNumber(form.plates.length)}).`, 'success');
    }
    if (job.status === 'Processing') return toast.show('الفرز لا يزال قيد المعالجة. انتظر حتى يكتمل لنسخ النتائج.', 'warning');
    if (!job.matchedPlatesCount) return toast.show('أحدث عملية فرز لا تحتوي على لوحات مطابقة لنسخها.', 'warning');
    setCopying(true);
    try {
      const results = await getResults(api(), job.id);
      const rows = results.groups.reduce((sum, g) => sum + g.rows.length, 0);
      if (!rows) return toast.show('أحدث عملية فرز لا تحتوي على لوحات مطابقة لنسخها.', 'warning');
      await Clipboard.setStringAsync(resultsCopyText(results));
      toast.show(`تم نسخ جميع نتائج الفرز (${formatNumber(rows)} مطابقة).`, 'success');
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      setCopying(false);
    }
  };

  const report = (then?: 'share') => {
    if (!job) return toast.show(then ? 'لا توجد نتائج فرز حالية لمشاركتها.' : 'لا توجد نتائج فرز حالية لتنزيلها.', 'info');
    if (job.status !== 'Completed') {
      return toast.show(job.status === 'Processing' ? 'الفرز لا يزال قيد المعالجة. انتظر حتى يكتمل.' : 'فشلت هذه العملية، فلا تقرير لها.', 'warning');
    }
    tick.selection();
    startExport('تقرير الفرز', exportFileName('تقرير الفرز', 'xlsx'), (target, signal) => exportJob(api(), job.id, target, signal), MIME.xlsx, then);
  };

  const clear = () => {
    if (!job && !form.file && !form.pasted.trim()) return toast.show('لا توجد بيانات أو نتائج حالية لمسحها.', 'info');
    form.dropFile();
    form.setPasted('');
    if (job) useSortingStore.getState().hide(job.id);
    toast.show('تم مسح واجهة الفرز (السجل محفوظ).', 'success');
  };

  return (
    <AvoidKeyboard>
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
        <FilterTypeCard value={form.filterType} onChange={form.setFilterType} />
      </View>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={<ThemedRefreshControl refreshing={dataFiles.isRefetching && !dataFiles.isPending} onRefresh={refresh} />}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.xl, gap: spacing.md }}
      >
        <DataPanel columns={form.columns} onColumnsChange={form.setColumns} />
        {canSort ? (
          <>
            {noDataFiles ? <Banner tone="warning" message={NO_DATA_FILES} /> : null}
            <CheckFileSort form={form} />
            <View onLayout={({ nativeEvent }) => (fileCardY.current = nativeEvent.layout.y)}>
              <ReferralFileCard form={form} />
            </View>
            <PasteCard form={form} />
          </>
        ) : (
          <Banner tone="warning" message={PERMISSION_INFO.canSort.denied} />
        )}
        <LatestJobCard />
      </ScrollView>
      <SortBar
        caption={
          form.file
            ? `سيُفرز ملف الإحالة: ${form.file.name}`
            : form.plates.length
              ? `سيُفرز ${formatNumber(form.plates.length)} لوحة ملصقة`
              : 'ارفع ملف الإحالة أو الصق اللوحات'
        }
        label={filterLabel}
        locked={!canSort}
        disabled={form.busy || (form.file !== null && !form.fileReady)}
        loading={form.starting === 'file' || form.starting === 'paste'}
        onStart={start}
        onCopy={() => void copy()}
        onClear={clear}
        onDownload={() => report()}
        onShare={() => report('share')}
      />
    </AvoidKeyboard>
  );
}
