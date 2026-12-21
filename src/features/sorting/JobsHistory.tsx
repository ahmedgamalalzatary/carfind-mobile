// "سجل الإحالة" (contract 8.4): every sort job, paged, with a stats strip; open the results, export
// (full / matched / unmatched), share on WhatsApp, delete; select several for one combined Excel.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Linking, Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { ActionBar, Badge, Button, Card, CheckMark, EmptyState, ErrorState, IconButton, ListHeading, LoadingState, MetricStrip, PaginationBar, SectionHeader, SelectionBar, Sheet, StatTile, ThemedRefreshControl, type IconName, useConfirm, useToast } from '@/components/ui';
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

const SOURCE_ICONS: Record<ReferralJob['sourceType'], IconName> = {
  FileUpload: 'file-excel-outline',
  DirectPaste: 'content-paste',
  CheckFile: 'file-check-outline',
  Certificates: 'file-document-outline',
};

export const openResults = (job: ReferralJob) => router.push({ pathname: '/sorting-results', params: { id: job.id } });

export function JobsHistory() {
  const { spacing } = useTheme();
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

  const switchSelecting = () => {
    setSelecting((v) => !v);
    setSelected([]);
  };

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
              <StatTile label="عمليات الفرز" value={totalCount} icon="clipboard-list-outline" tone="info" />
              <StatTile label="قيد المعالجة" value={stats.processing} icon="sync" tone="warning" />
              <StatTile label="لوحات مرفوعة" value={stats.plates} icon="format-list-numbered" tone="violet" />
            </View>
            <ListHeading
              title="سجل عمليات الفرز"
              trailing={
                selecting ? null : (
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <IconButton icon="checkbox-multiple-marked-outline" label="تحديد عمليات" tone="primary" onPress={switchSelecting} />
                    <IconButton icon="delete-sweep-outline" label="حذف الكل" tone="danger" disabled={!totalCount} onPress={removeAll} />
                  </View>
                )
              }
            />
            {selecting ? (
              <SelectionBar text={`${formatNumber(selected.length)} محددة`}>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Button
                    label={`Excel مجمّع (${formatNumber(selected.length)})`}
                    icon="microsoft-excel"
                    size="sm"
                    disabled={!selected.length}
                    style={{ flex: 1 }}
                    onPress={() =>
                      startExport(`تقرير مجمّع لـ ${formatNumber(selected.length)} عملية`, exportFileName('تقرير فرز مجمّع', 'xlsx'), (target, signal) =>
                        exportCombined(api(), selected, target, signal),
                      MIME.xlsx)
                    }
                  />
                  <Button label="إلغاء التحديد" size="sm" variant="ghost" onPress={switchSelecting} />
                </View>
              </SelectionBar>
            ) : null}
          </View>
        }
        ListEmptyComponent={<EmptyState title="لا توجد عمليات فرز بعد" hint="ابدأ فرزاً من تبويب «الفرز والإحالة»." />}
        renderItem={({ item }) => {
          const status = JOB_STATUS[item.status];
          const isSelected = selected.includes(item.id);
          const done = item.status === 'Completed';
          return (
            <Card accessibilityLabel={`عملية فرز ${formatDateTime(item.createdAt)}`} selected={selecting && isSelected}>
              <Pressable
                accessibilityRole={selecting ? 'checkbox' : 'button'}
                accessibilityState={selecting ? { checked: isSelected } : { disabled: !done }}
                accessibilityLabel={selecting ? `تحديد عملية ${formatDateTime(item.createdAt)}` : `نتائج عملية ${formatDateTime(item.createdAt)}`}
                onPress={() => (selecting ? toggle(item.id) : done && openResults(item))}
                style={{ gap: spacing.sm }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  {selecting ? <CheckMark checked={isSelected} /> : null}
                  <View style={{ flex: 1 }}>
                    <SectionHeader
                      title={`${SOURCE_LABELS[item.sourceType]} • ${FILTER_TYPES.find((x) => x.value === item.filterType)?.label ?? ''}`}
                      subtitle={formatDateTime(item.createdAt)}
                      icon={SOURCE_ICONS[item.sourceType]}
                      tone={done ? 'primary' : item.status === 'Processing' ? 'warning' : 'danger'}
                      trailing={<Badge text={status.label} tone={status.tone} />}
                    />
                  </View>
                </View>
                <MetricStrip
                  items={[
                    { label: 'لوحة', value: item.totalReferralPlates },
                    { label: 'مطابقة', value: item.matchedPlatesCount, tone: 'success' },
                    { label: 'غير مطابقة', value: item.unmatchedPlatesCount, tone: 'neutral' },
                    { label: 'مستبعدة', value: item.skippedPlatesCount, tone: 'warning' },
                  ]}
                />
              </Pressable>
              {!selecting ? (
                <ActionBar
                  actions={[
                    { label: 'النتائج', icon: 'table-eye', disabled: !done, onPress: () => openResults(item) },
                    { label: 'تصدير', icon: 'download-outline', tone: 'info', disabled: !done, onPress: () => setExporting(item) },
                    { label: 'واتساب', icon: 'whatsapp', disabled: !done, onPress: () => void shareWhatsApp(item) },
                    { label: 'حذف', icon: 'trash-can-outline', tone: 'danger', onPress: () => remove(item) },
                  ]}
                />
              ) : null}
            </Card>
          );
        }}
        ListFooterComponent={
          <PaginationBar page={page} totalPages={totalPages(totalCount, PAGE_SIZE)} totalCount={totalCount} onChange={setPage} disabled={jobs.isFetching} />
        }
      />
      <Sheet visible={exporting !== null} title="تصدير نتيجة الفرز" icon="microsoft-excel" onClose={() => setExporting(null)}>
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
