// "سجل وتاريخ الإحالات" (contract 8.4): every sort job, paged, with a stats strip. A card opens in place to
// its results; its buttons copy, append to the check file, download, share and delete. Selecting several
// (long press, or the button) gives one combined Excel.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Badge, Button, Card, CheckMark, Divider, EmptyState, ErrorState, Icon, ListHeading, LoadingState, MetricStrip, PaginationBar, StatTile, ThemedRefreshControl, useConfirm, useToast, type IconName } from '@/components/ui';
import { useExport } from '@/features/files/ExportSheet';
import { exportFileName, MIME } from '@/lib/files';
import { formatDateTime, formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { toneColors, useTheme, type Tone } from '@/theme';

import { listJobs } from './api';
import { refreshJobs, sortingKeys } from './queries';
import { deleteAllJobs, deleteJob, exportCombined, jobStats, totalPages } from './results';
import { AppendToCheckFileSheet, ReportMenu } from './ResultSheets';
import { ResultsPanel } from './ResultsPanel';
import { FILTER_TYPES, JOB_STATUS, SOURCE_LABELS, type JobStatus, type ReferralJob } from './rules';
import { useCopyResults } from './useCopyResults';

const PAGE_SIZE = 20;

const STATUS_ICONS: Record<JobStatus, IconName> = {
  Completed: 'check-circle',
  Processing: 'timer-sand',
  Failed: 'alert-circle-outline',
};

const toggled = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

export function JobsHistory() {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const startExport = useExport();
  const queryClient = useQueryClient();
  const { copy, copyingId } = useCopyResults();
  const scroll = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [report, setReport] = useState<{ job: ReferralJob; action: 'download' | 'share' } | null>(null);
  const [appendingId, setAppendingId] = useState<string | null>(null);
  /** The job being deleted, or 'all'. */
  const [deleting, setDeleting] = useState<string | null>(null);
  const jobs = useQuery({
    queryKey: [...sortingKeys.all, 'page', page],
    queryFn: ({ signal }) => listJobs(api(), page, PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => (query.state.data?.items.some((j) => j.status === 'Processing') ? 3_000 : false),
  });

  if (jobs.isPending) return <LoadingState label="جارٍ تحميل سجل الإحالات" />;
  if (jobs.isError) return <ErrorState message={jobs.error.message} onRetry={() => void jobs.refetch()} />;
  const { items, totalCount } = jobs.data;
  const stats = jobStats(items);
  const pages = totalPages(totalCount, PAGE_SIZE);
  // Only a finished sort has anything to put in the combined Excel.
  const selectable = items.filter((j) => j.status === 'Completed').map((j) => j.id);
  const allSelected = selectable.length > 0 && selectable.every((id) => selected.includes(id));

  const goTo = (next: number) => {
    setPage(next);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };
  const startSelecting = (first?: string) => {
    setSelecting(true);
    setSelected(first ? [first] : []);
  };
  const stopSelecting = () => {
    setSelecting(false);
    setSelected([]);
  };

  const remove = async (job: ReferralJob) => {
    const yes = await confirm({
      title: 'حذف مهمة الإحالة',
      itemName: `مهمة فرز (${formatNumber(job.totalReferralPlates)} لوحة)`,
      message: 'تُحذف المهمة ونتائج الفرز الخاصة بها نهائياً. لا يمكن استرجاعها بعد الحذف.',
      destructive: true,
    });
    if (!yes) return;
    setDeleting(job.id);
    try {
      await deleteJob(api(), job.id);
      toast.show('تم حذف مهمة الإحالة.', 'success');
      // The last card of the last page: step back instead of showing an empty page.
      if (items.length === 1 && page > 1) setPage(page - 1);
      void refreshJobs(queryClient);
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      setDeleting(null);
    }
  };

  const removeAll = async () => {
    const yes = await confirm({
      title: 'حذف كافة سجلات الإحالة',
      message: `تُحذف كل عمليات الفرز والإحالة الخاصة بحسابك (${formatNumber(totalCount)} عملية) ونتائجها نهائياً.`,
      cancelLabel: 'إلغاء',
      icon: 'delete-sweep',
      destructive: true,
    });
    if (!yes) return;
    setDeleting('all');
    try {
      const count = await deleteAllJobs(api());
      toast.show(count ? `تم حذف ${formatNumber(count)} عملية.` : 'لا توجد عمليات للحذف.', 'success');
      setPage(1);
      void refreshJobs(queryClient);
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      setDeleting(null);
    }
  };

  const combined = (then?: 'share') => {
    tick.selection();
    startExport(
      `نتائج فرز مجمّعة (${formatNumber(selected.length)} مهام)`,
      exportFileName('تقرير فرز مجمّع', 'xlsx'),
      (target, signal) => exportCombined(api(), selected, target, signal),
      MIME.xlsx,
      then,
    );
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Twenty cards at most, and an open one holds tables that scroll by themselves: a plain scroll view. */}
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={<ThemedRefreshControl refreshing={jobs.isRefetching && !stats.processing} onRefresh={() => void jobs.refetch()} />}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.md }}
      >
        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <StatTile slim label="إجمالي المهام" value={totalCount} icon="clipboard-text" tone="info" />
            <StatTile slim label="قيد المعالجة" value={stats.processing} icon="sync" tone={stats.processing ? 'warning' : 'neutral'} glow={stats.processing > 0} />
            <StatTile slim label="اللوحات" value={stats.plates} icon="format-list-numbered" tone="violet" />
            <StatTile slim label="المطابقات" value={stats.matched} icon="check-decagram" tone="primary" glow={stats.matched > 0} />
          </View>
          {pages > 1 ? (
            <AppText variant="caption" color="textMuted" align="center">
              المعالجة واللوحات والمطابقات من الصفحة المعروضة.
            </AppText>
          ) : null}
        </View>

        <ListHeading title={`سجل مهام الإحالة (${formatNumber(totalCount)})`} />
        {items.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
            {selecting ? (
              <>
                <Button
                  label={allSelected ? 'إلغاء الكل' : 'تحديد الكل'}
                  size="sm"
                  variant="ghost"
                  disabled={!selectable.length}
                  onPress={() => {
                    tick.selection();
                    setSelected((ids) => (allSelected ? ids.filter((id) => !selectable.includes(id)) : [...new Set([...ids, ...selectable])]));
                  }}
                />
                <Button label="إغلاق" size="sm" variant="quiet" onPress={stopSelecting} />
              </>
            ) : (
              <>
                <Button label="مسح السجل" icon="delete-sweep" size="sm" variant="dangerOutline" loading={deleting === 'all'} onPress={() => void removeAll()} />
                <Button label="تحديد متعدد" icon="format-list-checks" size="sm" variant="secondary" onPress={() => startSelecting()} />
                {stats.processing ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <AppText variant="caption" weight="bold" color="primary">
                      تحديث حي
                    </AppText>
                  </View>
                ) : null}
              </>
            )}
          </View>
        ) : (
          <Card>
            <EmptyState icon="history" title="لا توجد مهام إحالة سابقة" hint="تظهر هنا كل مهام الفرز والإحالة ونتائجها فور إتمامها." />
          </Card>
        )}

        {items.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            open={open.includes(job.id)}
            selecting={selecting}
            selected={selected.includes(job.id)}
            copying={copyingId === job.id}
            deleting={deleting === job.id}
            onPress={() => {
              tick.selection();
              if (selecting) setSelected((ids) => toggled(ids, job.id));
              else setOpen((ids) => toggled(ids, job.id));
            }}
            onLongPress={() => {
              if (selecting) return;
              tick.heavy();
              startSelecting(job.id);
            }}
            onCopy={() => void copy(job)}
            onAppend={() => setAppendingId(job.id)}
            onReport={(action) => setReport({ job, action })}
            onDelete={() => void remove(job)}
          />
        ))}
        <PaginationBar page={page} totalPages={pages} totalCount={totalCount} itemLabel="مهمة" onChange={goTo} disabled={jobs.isFetching} />
      </ScrollView>
      {selecting ? <CombinedBar count={selected.length} onShare={() => combined('share')} onDownload={() => combined()} onClose={stopSelecting} /> : null}
      <ReportMenu request={report} onClose={() => setReport(null)} />
      {appendingId ? <AppendToCheckFileSheet jobId={appendingId} onClose={() => setAppendingId(null)} /> : null}
    </View>
  );
}

type JobCardProps = {
  job: ReferralJob;
  open: boolean;
  selecting: boolean;
  selected: boolean;
  copying: boolean;
  deleting: boolean;
  onPress: () => void;
  onLongPress: () => void;
  onCopy: () => void;
  onAppend: () => void;
  onReport: (action: 'download' | 'share') => void;
  onDelete: () => void;
};

function JobCard({ job, open, selecting, selected, copying, deleting, onPress, onLongPress, onCopy, onAppend, onReport, onDelete }: JobCardProps) {
  const { colors, radius, spacing } = useTheme();
  const status = JOB_STATUS[job.status];
  const done = job.status === 'Completed';
  const expanded = open && !selecting;
  const when = formatDateTime(job.createdAt);
  const edge = job.status === 'Processing' ? `${colors.warning}99` : expanded ? `${colors.primary}80` : undefined;

  return (
    <Card selected={selecting && selected} style={edge && !(selecting && selected) ? { borderColor: edge, borderWidth: 1.5 } : null}>
      <Pressable
        accessibilityRole={selecting ? 'checkbox' : 'button'}
        accessibilityState={selecting ? { checked: selected, disabled: !done } : { expanded }}
        accessibilityLabel={`${selecting ? 'تحديد' : 'نتائج'} عملية ${when}`}
        disabled={selecting && !done}
        onPress={onPress}
        onLongPress={done ? onLongPress : undefined}
        style={{ gap: spacing.md, opacity: selecting && !done ? 0.5 : 1 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          {selecting ? <CheckMark checked={selected} round /> : null}
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            <Badge text={status.label} tone={status.tone} icon={STATUS_ICONS[job.status]} />
            <Badge text={FILTER_TYPES.find((f) => f.value === job.filterType)?.label ?? ''} />
            <Badge text={SOURCE_LABELS[job.sourceType]} />
          </View>
          {selecting ? null : (
            <View style={{ padding: spacing.xs, borderRadius: radius.pill, backgroundColor: expanded ? colors.primarySoft : colors.surfaceRaised }}>
              <Icon name={expanded ? 'chevron-up' : 'chevron-down'} color={expanded ? 'primary' : 'textMuted'} />
            </View>
          )}
        </View>
        <MetricStrip
          items={[
            { label: 'إجمالي اللوحات', value: job.totalReferralPlates },
            { label: 'المطابقات', value: job.matchedPlatesCount, tone: 'primary' },
            { label: 'غير المطابقة', value: job.unmatchedPlatesCount, tone: 'neutral' },
            ...(job.skippedPlatesCount ? [{ label: 'مستبعدة', value: job.skippedPlatesCount, tone: 'pink' as const }] : []),
          ]}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Icon name="clock-outline" size={14} color="textSubtle" />
          <AppText variant="caption" color="textMuted">
            {when}
          </AppText>
        </View>
      </Pressable>
      {selecting ? null : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {done && job.matchedPlatesCount ? <CardButton icon="content-copy" label="نسخ النتائج" loading={copying} onPress={onCopy} /> : null}
          {done && job.matchedPlatesCount + job.unmatchedPlatesCount ? (
            <CardButton icon="playlist-check" label="إلحاق بملف التشييك" text="إلحاق" tone="primary" onPress={onAppend} />
          ) : null}
          {done ? <CardButton icon="download-outline" label="تنزيل النتائج" tone="primary" onPress={() => onReport('download')} /> : null}
          {done ? <CardButton icon="share-variant" label="مشاركة النتائج" onPress={() => onReport('share')} /> : null}
          <CardButton icon="trash-can-outline" label="حذف المهمة" tone="danger" loading={deleting} onPress={onDelete} />
        </View>
      )}
      {expanded ? (
        <>
          <Divider />
          <ResultsPanel job={job} />
        </>
      ) : null}
    </Card>
  );
}

/** The outlined square buttons of a card and of the selection bar; one may carry a word. */
function CardButton({
  icon,
  label,
  text,
  tone = 'neutral',
  size = 40,
  disabled = false,
  loading = false,
  onPress,
}: {
  icon: IconName;
  label: string;
  text?: string;
  tone?: Tone;
  size?: number;
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
}) {
  const { colors, radius, spacing } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={() => {
        tick.selection();
        onPress();
      }}
      hitSlop={4}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.xs,
        minWidth: size,
        height: size,
        paddingHorizontal: text ? spacing.md : 0,
        borderRadius: radius.sm,
        borderWidth: 1.2,
        borderColor: tone === 'neutral' ? colors.border : `${strong}80`,
        backgroundColor: pressed ? soft : colors.surface,
        opacity: disabled ? 0.45 : 1,
      })}
    >
      {loading ? <ActivityIndicator size="small" color={strong} /> : <Icon name={icon} size={19} color={tone === 'neutral' ? 'text' : tone} />}
      {text ? (
        <AppText variant="label" weight="bold">
          {text}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/** The bar at the foot while selecting: how many, share or download them as one Excel, and close. */
function CombinedBar({ count, onShare, onDownload, onClose }: { count: number; onShare: () => void; onDownload: () => void; onClose: () => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        borderTopWidth: 1,
        borderColor: colors.border,
        borderTopLeftRadius: radius.xl,
        borderTopRightRadius: radius.xl,
        backgroundColor: colors.surface,
        boxShadow: `0px -3px 12px 0px ${colors.shadow}`,
      }}
    >
      <View>
        <Badge text={`${formatNumber(count)} محددة`} tone="primary" icon="check-circle" />
      </View>
      <Button label="مشاركة الإكسل" accessibilityLabel="مشاركة الإكسل المجمّع" icon="share-variant" size="sm" disabled={!count} onPress={onShare} style={{ flex: 1, minHeight: 46 }} />
      <CardButton icon="download-outline" label="تنزيل الإكسل المجمّع" tone="primary" size={46} disabled={!count} onPress={onDownload} />
      <CardButton icon="close" label="إلغاء التحديد" size={46} onPress={onClose} />
    </View>
  );
}
