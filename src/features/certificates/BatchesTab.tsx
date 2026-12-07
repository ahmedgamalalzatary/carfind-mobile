// Certificate batches (contract 10): the latest batch, then every batch with its totals and
// progress; with the sort permission a ready batch is sorted (New / Full) like any referral job.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Badge, Banner, Button, Card, EmptyState, ErrorState, LoadingState, MetricStrip, PaginationBar, ProgressBar, SectionHeader, Sheet, ThemedRefreshControl, useToast } from '@/components/ui';
import { hasPermission } from '@/features/account/permissions';
import { useMyPermissions } from '@/features/auth/queries';
import { listBatches, sortBatch } from '@/features/sorting/api';
import { refreshJobs, sortingKeys, useLatestBatch } from '@/features/sorting/queries';
import { batchSortNote, FILTER_TYPES, type FilterType } from '@/features/sorting/rules';
import { BATCH_WARNING } from '@/features/sorting/StartSortPanel';
import { useSortingStore } from '@/features/sorting/store';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { Choices } from '@/components/ui/Choices';
import { batchProgress, PAGE_SIZE, type CertificateBatch } from './rules';

export function BatchesTab() {
  const { spacing } = useTheme();
  const permissions = useMyPermissions();
  const canSort = hasPermission(permissions.data, 'canSort');
  const latest = useLatestBatch(true);
  const [page, setPage] = useState(1);
  const [sorting, setSorting] = useState<CertificateBatch | null>(null);
  const batches = useQuery({
    queryKey: [...sortingKeys.batches, 'page', page],
    queryFn: ({ signal }) => listBatches(api(), page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });

  let body;
  if (batches.isPending) body = <LoadingState />;
  else if (batches.isError) body = <ErrorState message={batches.error.message} onRetry={() => void batches.refetch()} />;
  else if (!batches.data.items.length) body = <EmptyState title="لا توجد دفعات بعد" hint="تتكوّن الدفعة من الشهادات التي تصل معاً في مزامنة واحدة." />;
  else
    body = (
      <>
        {batches.data.items.map((b) => (
          <BatchCard key={b.batchNo} batch={b} canSort={canSort} onSort={() => setSorting(b)} />
        ))}
        <PaginationBar
          page={page}
          totalPages={Math.max(1, Math.ceil(batches.data.totalCount / PAGE_SIZE))}
          totalCount={batches.data.totalCount}
          onChange={setPage}
          disabled={batches.isFetching}
        />
      </>
    );

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      refreshControl={
        <ThemedRefreshControl
          refreshing={batches.isRefetching}
          onRefresh={() => {
            void batches.refetch();
            void latest.refetch();
          }}
        />
      }
    >
      {latest.data ? (
        <Banner
          tone={latest.data.isReady ? 'success' : 'info'}
          message={`أحدث دفعة: ${latest.data.batchNo} • ${formatDateTime(latest.data.createdAt)} • ${latest.data.isReady ? 'جاهزة للفرز' : 'قيد المعالجة'}`}
        />
      ) : null}
      {body}
      {sorting ? <SortSheet batch={sorting} onClose={() => setSorting(null)} /> : null}
    </ScrollView>
  );
}

function BatchCard({ batch: b, canSort, onSort }: { batch: CertificateBatch; canSort: boolean; onSort: () => void }) {
  return (
    <Card accessibilityLabel={`الدفعة ${b.batchNo}`}>
      <SectionHeader
        title={`الدفعة ${b.batchNo}`}
        subtitle={formatDateTime(b.createdAt)}
        icon="layers"
        tone="violet"
        trailing={<Badge text={b.isReady ? 'جاهزة' : 'قيد المعالجة'} tone={b.isReady ? 'success' : 'warning'} />}
      />
      <MetricStrip
        items={[
          { label: 'إجمالي', value: b.total },
          { label: 'مستخرجة', value: b.extracted, tone: 'success' },
          { label: 'مراجعة', value: b.needsReview, tone: 'warning' },
          { label: 'فشلت', value: b.failed, tone: b.failed ? 'danger' : 'neutral' },
        ]}
      />
      {!b.isReady ? <ProgressBar label={`${formatNumber(b.pending)} متبقية`} fraction={batchProgress(b)} /> : null}
      {canSort ? <Button label={`فرز الدفعة ${b.batchNo}`} icon="lightning-bolt" fullWidth onPress={onSort} disabled={!b.isReady} /> : null}
    </Card>
  );
}

function SortSheet({ batch, onClose }: { batch: CertificateBatch; onClose: () => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [filterType, setFilterType] = useState<FilterType>('New');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const start = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const result = await sortBatch(api(), batch.batchNo, filterType);
      useSortingStore.getState().watch(result.referralJobId);
      void refreshJobs(queryClient);
      toast.show(batchSortNote(result), 'info');
      onClose();
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible title={`فرز الدفعة ${batch.batchNo}`} icon="lightning-bolt" onClose={onClose}>
      <View style={{ gap: spacing.md }}>
        <Banner tone="warning" message={BATCH_WARNING} />
        <Choices role="radio" options={FILTER_TYPES.map((f) => [f.value, f.label] as const)} value={filterType} onChange={setFilterType} />
        <AppText variant="caption" color="textMuted">
          {FILTER_TYPES.find((f) => f.value === filterType)!.about}
        </AppText>
        <AppText color="textMuted">تتابع النتيجة في «الفرز» ← «آخر عملية فرز».</AppText>
        {problem ? <Banner tone="danger" message={problem} /> : null}
        <Button label="بدء الفرز" icon="filter-check-outline" onPress={() => void start()} loading={busy} fullWidth />
      </View>
    </Sheet>
  );
}
