// "سجل الإحالة" (contract 8.4): every sort job, paged, with a stats strip; open the results, export
// (full / matched / unmatched), share on WhatsApp, delete; select several for one combined Excel.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Linking, Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import {
  AppText,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PaginationBar,
  Sheet,
  ThemedRefreshControl,
  useConfirm,
  useToast,
} from '@/components/ui';
import { useExport } from '@/features/files/ExportSheet';
import { exportFileName, MIME } from '@/lib/files';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { listJobs } from './api';
import { refreshJobs, sortingKeys } from './queries';
import { deleteAllJobs, deleteJob, exportCombined, exportReport, jobStats, totalPages, whatsAppLink, type ReportKind } from './results';
import { FILTER_TYPES, JOB_STATUS, SOURCE_LABELS, type ReferralJob } from './rules';

const PAGE_SIZE = 20;

const REPORTS: { kind: ReportKind; label: string; name: string }[] = [
  { kind: 'full', label: 'التقرير الكامل', name: 'تقرير الفرز' },
  { kind: 'matched', label: 'المطابقة فقط', name: 'المطابقة' },
  { kind: 'unmatched', label: 'غير المطابقة فقط', name: 'غير المطابقة' },
];

export const openResults = (job: ReferralJob) => router.push({ pathname: '/sorting-results', params: { id: job.id } });

export function JobsHistory() {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const startExport = useExport();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [exporting, setExporting] = useState<ReferralJob | null>(null);
  const jobs = useQuery({
    queryKey: [...sortingKeys.all, 'page', page],
    queryFn: ({ signal }) => listJobs(api(), page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => (query.state.data?.items.some((j) => j.status === 'Processing') ? 3_000 : false),
  });

  if (jobs.isPending) return <LoadingState />;
  if (jobs.isError) return <ErrorState message={jobs.error.message} onRetry={() => void jobs.refetch()} />;
  const { items, totalCount } = jobs.data;
  const stats = jobStats(items);
  const toggle = (id: string) => setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const remove = (job: ReferralJob) =>
    void confirm({ title: 'حذف عملية الفرز؟', message: 'تُحذف العملية ونتائجها نهائياً.', confirmLabel: 'حذف', destructive: true }).then(async (yes) => {
      if (!yes) return;
      try {
        await deleteJob(api(), job.id);
        toast.show('تم حذف عملية الفرز.', 'success');
        void refreshJobs(queryClient);
      } catch (error) {
        toast.show(toApiError(error).message, 'error');
      }
    });

  const removeAll = () =>
    void confirm({ title: 'حذف كل عمليات الفرز؟', message: 'تُحذف كل العمليات ونتائجها نهائياً.', confirmLabel: 'حذف الكل', destructive: true }).then(
      async (yes) => {
        if (!yes) return;
        try {
          const count = await deleteAllJobs(api());
          toast.show(count ? `تم حذف ${formatNumber(count)} عملية.` : 'لا توجد عمليات للحذف.', 'success');
          setPage(1);
          void refreshJobs(queryClient);
        } catch (error) {
          toast.show(toApiError(error).message, 'error');
        }
      },
    );

  const shareWhatsApp = async (job: ReferralJob) => {
    try {
      const link = await whatsAppLink(api(), job.id);
      await Linking.openURL(link.shareUrl);
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    }
  };

  const statBox = (label: string, value: number) => (
    <View style={{ flex: 1, alignItems: 'center', padding: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border }}>
      <AppText variant="title" weight="bold">
        {formatNumber(value)}
      </AppText>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
    </View>
  );

  return (
    <>
      <FlatList
        data={items}
        keyExtractor={(j) => j.id}
        refreshControl={<ThemedRefreshControl refreshing={jobs.isRefetching} onRefresh={() => void jobs.refetch()} />}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        ListHeaderComponent={
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {statBox('عمليات الفرز', totalCount)}
              {statBox('قيد المعالجة', stats.processing)}
              {statBox('لوحات مرفوعة', stats.plates)}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <Button
                label={selecting ? 'إلغاء التحديد' : 'تحديد عمليات'}
                size="sm"
                variant="ghost"
                onPress={() => {
                  setSelecting((v) => !v);
                  setSelected([]);
                }}
              />
              {selecting ? (
                <Button
                  label={`Excel مجمّع (${formatNumber(selected.length)})`}
                  size="sm"
                  disabled={!selected.length}
                  onPress={() =>
                    startExport(`تقرير مجمّع لـ ${formatNumber(selected.length)} عملية`, exportFileName('تقرير فرز مجمّع', 'xlsx'), (target, signal) =>
                      exportCombined(api(), selected, target, signal),
                    MIME.xlsx)
                  }
                />
              ) : (
                <Button label="حذف الكل" size="sm" variant="danger" disabled={!totalCount} onPress={removeAll} />
              )}
            </View>
          </View>
        }
        ListEmptyComponent={<EmptyState title="لا توجد عمليات فرز بعد" hint="ابدأ فرزاً من تبويب «الفرز»." />}
        renderItem={({ item }) => {
          const status = JOB_STATUS[item.status];
          const isSelected = selected.includes(item.id);
          const done = item.status === 'Completed';
          return (
            <Card accessibilityLabel={`عملية فرز ${formatDateTime(item.createdAt)}`}>
              <Pressable
                accessibilityRole={selecting ? 'checkbox' : 'button'}
                accessibilityState={selecting ? { checked: isSelected } : { disabled: !done }}
                accessibilityLabel={selecting ? `تحديد عملية ${formatDateTime(item.createdAt)}` : `نتائج عملية ${formatDateTime(item.createdAt)}`}
                onPress={() => (selecting ? toggle(item.id) : done && openResults(item))}
                style={{ gap: spacing.xs }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  {selecting ? <AppText weight="bold">{isSelected ? '☑' : '☐'}</AppText> : null}
                  <AppText weight="bold" style={{ flex: 1 }}>
                    {`${SOURCE_LABELS[item.sourceType]} • ${FILTER_TYPES.find((f) => f.value === item.filterType)?.label ?? ''}`}
                  </AppText>
                  <Badge text={status.label} tone={status.tone} />
                </View>
                <AppText>
                  {`${formatNumber(item.totalReferralPlates)} لوحة • ${formatNumber(item.matchedPlatesCount)} مطابقة • ${formatNumber(item.unmatchedPlatesCount)} غير مطابقة • ${formatNumber(item.skippedPlatesCount)} مستبعدة`}
                </AppText>
                <AppText variant="caption" color="textMuted">
                  {formatDateTime(item.createdAt)}
                </AppText>
              </Pressable>
              {!selecting ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <Button label="النتائج" size="sm" disabled={!done} onPress={() => openResults(item)} />
                  <Button label="تصدير" size="sm" variant="secondary" disabled={!done} onPress={() => setExporting(item)} />
                  <Button label="واتساب" size="sm" variant="secondary" disabled={!done} onPress={() => void shareWhatsApp(item)} />
                  <Button label="حذف" size="sm" variant="danger" onPress={() => remove(item)} />
                </View>
              ) : null}
            </Card>
          );
        }}
        ListFooterComponent={
          <PaginationBar page={page} totalPages={totalPages(totalCount, PAGE_SIZE)} totalCount={totalCount} onChange={setPage} disabled={jobs.isFetching} />
        }
      />
      <Sheet visible={exporting !== null} title="تصدير نتيجة الفرز" onClose={() => setExporting(null)}>
        <View style={{ gap: spacing.sm }}>
          {REPORTS.map((r) => (
            <Button
              key={r.kind}
              label={r.label}
              variant="secondary"
              fullWidth
              onPress={() => {
                const job = exporting!;
                setExporting(null);
                startExport(r.label, exportFileName(r.name, 'xlsx'), (target, signal) => exportReport(api(), job.id, r.kind, target, signal), MIME.xlsx);
              }}
            />
          ))}
        </View>
      </Sheet>
    </>
  );
}
