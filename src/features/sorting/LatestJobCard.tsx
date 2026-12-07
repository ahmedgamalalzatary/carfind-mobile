// The latest sort on the sorting tab (contract 8.3): its state while it runs, the totals when done,
// and quick actions: copy the matched plates, the Excel report, hide the card. A job started from
// this phone is announced once when it ends.
import * as Clipboard from 'expo-clipboard';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { ActionBar, AppText, Badge, Button, Card, MetricStrip, SectionHeader, useToast } from '@/components/ui';
import { useExport } from '@/features/files/ExportSheet';
import { exportFileName, MIME } from '@/lib/files';
import { formatDateTime, formatNumber } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { exportJob, jobResults } from './api';
import { openResults } from './JobsHistory';
import { useLatestJob } from './queries';
import { FILTER_TYPES, JOB_STATUS, jobDoneMessage, SOURCE_LABELS } from './rules';
import { useSortingStore } from './store';

export function LatestJobCard() {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const startExport = useExport();
  const latest = useLatestJob();
  const watching = useSortingStore((s) => s.watchingJobId);
  const hidden = useSortingStore((s) => s.hiddenJobId);
  const job = latest.data ?? null;

  useEffect(() => {
    if (!job || job.id !== watching || job.status === 'Processing') return;
    useSortingStore.getState().stopWatching();
    if (job.status === 'Completed') toast.show(jobDoneMessage(job.matchedPlatesCount, job.totalReferralPlates), 'success');
    else toast.show('فشلت عملية الفرز. حاول مرة أخرى.', 'error');
  }, [job, watching, toast]);

  if (!job || job.id === hidden) return null;
  const status = JOB_STATUS[job.status];

  const copyResults = async () => {
    try {
      const results = await jobResults(api(), job.id);
      const plates = [...new Set(results.groups.flatMap((g) => g.rows.map((r) => formatPlate(r.normalizedPlate))))];
      if (!plates.length) return toast.show('لا توجد لوحات مطابقة للنسخ.', 'info');
      await Clipboard.setStringAsync(plates.join('\n'));
      toast.show(`تم نسخ ${formatNumber(plates.length)} لوحة.`, 'success');
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    }
  };

  return (
    <Card accessibilityLabel="آخر عملية فرز">
      <SectionHeader
        title="آخر عملية فرز"
        subtitle={`${SOURCE_LABELS[job.sourceType]} • ${FILTER_TYPES.find((f) => f.value === job.filterType)?.label ?? ''} • ${formatDateTime(job.createdAt)}`}
        icon="layers-outline"
        tone="violet"
        trailing={<Badge text={status.label} tone={status.tone} />}
      />
      {job.status === 'Processing' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <ActivityIndicator color={colors.primary} />
          <AppText weight="semibold">{`جارٍ فرز ${formatNumber(job.totalReferralPlates)} لوحة…`}</AppText>
        </View>
      ) : (
        <MetricStrip
          items={[
            { label: 'لوحة', value: job.totalReferralPlates },
            { label: 'مطابقة', value: job.matchedPlatesCount, tone: 'success' },
            { label: 'غير مطابقة', value: job.unmatchedPlatesCount, tone: 'neutral' },
            ...(job.skippedPlatesCount ? [{ label: 'مستبعدة', value: job.skippedPlatesCount, tone: 'warning' as const }] : []),
          ]}
        />
      )}
      {job.status === 'Completed' ? <Button label="عرض النتائج" icon="table-eye" onPress={() => openResults(job)} fullWidth /> : null}
      <ActionBar
        actions={[
          job.status === 'Completed' && { label: 'نسخ النتائج', icon: 'content-copy', onPress: () => void copyResults() },
          job.status === 'Completed' && {
            label: 'تقرير Excel',
            icon: 'microsoft-excel',
            onPress: () => startExport('تقرير الفرز', exportFileName('تقرير الفرز', 'xlsx'), (target, signal) => exportJob(api(), job.id, target, signal), MIME.xlsx),
          },
          job.status !== 'Processing' && { label: 'إخفاء', icon: 'eye-off-outline', tone: 'neutral', onPress: () => useSortingStore.getState().hide(job.id) },
        ]}
      />
    </Card>
  );
}
