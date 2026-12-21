// "أحدث نتائج فرز" on the sorting page (contract 8.3): the newest sort, its state while it runs and its
// results when done. Copy, download and share are on the bar at the foot of the page. A job started from
// this phone is announced once when it ends, even with the card cleared away.
import { useEffect } from 'react';
import { View } from 'react-native';

import { AppText, Badge, Button, Card, Divider, Icon, Spinner, useToast } from '@/components/ui';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { useLatestJob } from './queries';
import { ResultsPanel } from './ResultsPanel';
import { FILTER_TYPES, jobDoneMessage, SOURCE_LABELS, type JobStatus } from './rules';
import { useSortingStore } from './store';

const LOOKS: Record<JobStatus, { text: string; tone: 'success' | 'warning' | 'danger'; icon: 'check-circle' | 'timer-sand' | 'alert-circle-outline' }> = {
  Completed: { text: 'تم الفرز بنجاح', tone: 'success', icon: 'check-circle' },
  Processing: { text: 'جارٍ الفرز والتحليل', tone: 'warning', icon: 'timer-sand' },
  Failed: { text: 'فشل الفرز', tone: 'danger', icon: 'alert-circle-outline' },
};

export function LatestJobCard() {
  const { colors, spacing } = useTheme();
  const toast = useToast();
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
  const look = LOOKS[job.status];

  return (
    <Card accessibilityLabel="أحدث نتائج فرز" style={{ borderColor: `${colors[look.tone]}73`, borderWidth: 1.5 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
        <Icon name="check-decagram" size={20} color="primary" />
        <AppText weight="bold" accessibilityRole="header" style={{ flexGrow: 1 }}>
          أحدث نتائج فرز
        </AppText>
        <Badge text={FILTER_TYPES.find((f) => f.value === job.filterType)?.label ?? ''} />
        <Badge text={look.text} tone={look.tone} icon={look.icon} />
      </View>
      <Divider />
      <AppText variant="caption" color="textMuted">{`${SOURCE_LABELS[job.sourceType]} • ${formatNumber(job.totalReferralPlates)} لوحة • ${formatDateTime(job.createdAt)}`}</AppText>
      {job.status === 'Processing' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Spinner size={32} />
          <AppText variant="label" weight="semibold" style={{ flex: 1 }}>{`جارٍ فرز ${formatNumber(job.totalReferralPlates)} لوحة…`}</AppText>
        </View>
      ) : (
        <ResultsPanel key={job.id} job={job}>
          <Button label="إخفاء من هذه الصفحة" icon="eye-off-outline" variant="dangerOutline" onPress={() => useSortingStore.getState().hide(job.id)} fullWidth />
        </ResultsPanel>
      )}
    </Card>
  );
}
