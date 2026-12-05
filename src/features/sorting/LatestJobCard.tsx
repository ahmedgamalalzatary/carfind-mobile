// The latest sort on the sorting tab (contract 8.3): its state while it runs, the totals when done,
// and quick actions: copy the matched plates, the Excel report, hide the card. A job started from
// this phone is announced once when it ends.
import * as Clipboard from 'expo-clipboard';
import { useEffect } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Badge, Button, Card, useToast } from '@/components/ui';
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
  const { spacing } = useTheme();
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
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
        <AppText variant="title" weight="bold">
          آخر عملية فرز
        </AppText>
        <Badge text={status.label} tone={status.tone} />
      </View>
      <AppText color="textMuted">
        {`${SOURCE_LABELS[job.sourceType]} • ${FILTER_TYPES.find((f) => f.value === job.filterType)?.label ?? ''} • ${formatDateTime(job.createdAt)}`}
      </AppText>
      {job.status === 'Processing' ? (
        <AppText>{`جارٍ فرز ${formatNumber(job.totalReferralPlates)} لوحة…`}</AppText>
      ) : (
        <AppText>
          {`${formatNumber(job.totalReferralPlates)} لوحة • ${formatNumber(job.matchedPlatesCount)} مطابقة • ${formatNumber(job.unmatchedPlatesCount)} غير مطابقة` +
            (job.skippedPlatesCount ? ` • ${formatNumber(job.skippedPlatesCount)} مستبعدة` : '')}
        </AppText>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {job.status === 'Completed' ? (
          <>
            <Button label="عرض النتائج" size="sm" onPress={() => openResults(job)} />
            <Button label="نسخ النتائج" size="sm" variant="secondary" onPress={() => void copyResults()} />
            <Button
              label="تقرير Excel"
              size="sm"
              variant="secondary"
              onPress={() =>
                startExport('تقرير الفرز', exportFileName('تقرير الفرز', 'xlsx'), (target, signal) => exportJob(api(), job.id, target, signal), MIME.xlsx)
              }
            />
          </>
        ) : null}
        {job.status !== 'Processing' ? (
          <Button label="إخفاء" size="sm" variant="ghost" onPress={() => useSortingStore.getState().hide(job.id)} />
        ) : null}
      </View>
    </Card>
  );
}
