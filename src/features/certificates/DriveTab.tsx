// Drive sync (contract 10, CertificateAdminController), for the super admin only: the status and
// counts, sync now, the sync details, a live Drive check, rebuilding the index and retrying the
// failed certificates.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Badge, Banner, Button, Card, ErrorState, LoadingState, Sheet, ThemedRefreshControl, useConfirm, useToast } from '@/components/ui';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { driveCheck, rebuildIndex, retryFailed, systemStatus, triggerSync } from './api';
import { LabeledSwitch } from '@/components/ui/Choices';
import { certificateKeys, refreshCertificates, useSyncStatus, useSystemStatus } from './queries';
import { BASELINE_PHASE, CERTIFICATE_STATUS, DRIVE_STATE, type CertificateStatus, type DriveCheck, type SystemStatus } from './rules';

const when = (value: string | null | undefined) => (value ? formatDateTime(value) : '—');

export function DriveTab() {
  const { spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const status = useSystemStatus();
  const [busy, setBusy] = useState<string | null>(null);
  const [includeStuck, setIncludeStuck] = useState(false);
  const [check, setCheck] = useState<DriveCheck | null>(null);
  const [details, setDetails] = useState(false);

  const run = async (key: string, action: () => Promise<string | void>) => {
    setBusy(key);
    try {
      const message = await action();
      if (message) toast.show(message, 'success');
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const testConnection = () =>
    run('connection', async () => {
      queryClient.setQueryData(certificateKeys.status, await systemStatus(api(), true));
    });

  const sync = () =>
    run('sync', async () => {
      await triggerSync(api());
      void refreshCertificates(queryClient);
      return 'بدأت المزامنة في الخلفية.';
    });

  const liveCheck = () =>
    run('check', async () => {
      setCheck(await driveCheck(api()));
    });

  const rebuild = () =>
    void confirm({
      title: 'إعادة بناء الفهرس؟',
      message: 'يُعاد حصر كل ملفات Drive من البداية في الخلفية. حالات الشهادات تبقى كما هي، وقد يستغرق ذلك وقتاً طويلاً.',
      confirmLabel: 'إعادة البناء',
    }).then((yes) => {
      if (yes)
        void run('rebuild', async () => {
          await rebuildIndex(api());
          void refreshCertificates(queryClient);
          return 'إعادة الفهرسة بدأت في الخلفية.';
        });
    });

  const retry = () =>
    run('retry', async () => {
      const { requeued } = await retryFailed(api(), includeStuck);
      void refreshCertificates(queryClient);
      return requeued ? `أُعيدت ${formatNumber(requeued)} شهادة للمعالجة.` : 'لا توجد شهادات فاشلة.';
    });

  if (status.isPending) return <LoadingState />;
  if (status.isError) return <ErrorState message={status.error.message} onRetry={() => void status.refetch()} />;

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      refreshControl={<ThemedRefreshControl refreshing={status.isRefetching} onRefresh={() => void status.refetch()} />}
    >
      <StatusCard status={status.data} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Button label="مزامنة الآن" onPress={() => void sync()} loading={busy === 'sync'} disabled={busy !== null} />
        <Button label="فحص الاتصال" variant="secondary" onPress={() => void testConnection()} loading={busy === 'connection'} disabled={busy !== null} />
        <Button label="تفاصيل المزامنة" variant="secondary" onPress={() => setDetails(true)} />
        <Button label="فحص Drive مباشر" variant="secondary" onPress={() => void liveCheck()} loading={busy === 'check'} disabled={busy !== null} />
      </View>
      {check ? <DriveCheckCard check={check} /> : null}
      <Card>
        <AppText variant="title" weight="bold">
          الشهادات الفاشلة
        </AppText>
        <AppText color="textMuted">تُعاد الفاشلة إلى الانتظار من المحاولة الأولى.</AppText>
        <LabeledSwitch label="تشمل العالقة" value={includeStuck} onChange={setIncludeStuck} />
        <AppText variant="caption" color="textMuted">
          العالقة: قيد المعالجة منذ مدة طويلة، أو في الانتظار حتى موعد محاولة مؤجلة.
        </AppText>
        <Button label="إعادة محاولة الفاشلة" onPress={() => void retry()} loading={busy === 'retry'} disabled={busy !== null} fullWidth />
      </Card>
      <Button label="إعادة بناء الفهرس" variant="danger" onPress={rebuild} loading={busy === 'rebuild'} disabled={busy !== null} fullWidth />
      <SyncDetailsSheet visible={details} onClose={() => setDetails(false)} />
    </ScrollView>
  );
}

function StatusCard({ status: s }: { status: SystemStatus }) {
  const { spacing } = useTheme();
  const state = DRIVE_STATE[s.driveState] ?? { label: s.driveState, tone: 'default' as const };
  const counts: [string, number][] = [
    ['في الانتظار', s.pending],
    ['قيد المعالجة', s.processing],
    ['مستخرجة', s.extracted],
    ['تحتاج مراجعة', s.needsReview],
    ['فشلت', s.failed],
    ['مفهرسة', s.indexed],
    ['محذوفة من Drive', s.removedFromDrive],
  ];
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
        <AppText variant="title" weight="bold">
          Google Drive
        </AppText>
        <Badge text={state.label} tone={state.tone} />
      </View>
      {s.driveAccountEmail ? <AppText>{s.driveAccountEmail}</AppText> : null}
      <AppText color="textMuted">{`آخر مزامنة: ${when(s.lastSyncAt)} • ملفات جديدة: ${formatNumber(s.lastSyncNewFiles)}`}</AppText>
      <AppText color="textMuted">{`الفهرسة الأولى: ${BASELINE_PHASE[s.baselinePhase] ?? s.baselinePhase}${s.baselineCompletedAt ? ` (${when(s.baselineCompletedAt)})` : ''}`}</AppText>
      <AppText color="textMuted">{`أحدث دفعة: ${s.latestBatchNo}`}</AppText>
      {s.lastError ? <Banner tone="danger" message={s.lastError} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {counts.map(([label, n]) => (
          <Badge key={label} text={`${label}: ${formatNumber(n)}`} tone="default" />
        ))}
      </View>
    </Card>
  );
}

function DriveCheckCard({ check: c }: { check: DriveCheck }) {
  const { spacing } = useTheme();
  const indexed = (s: string | null) => (s ? (CERTIFICATE_STATUS[s as CertificateStatus]?.label ?? s) : 'غير مفهرس');
  return (
    <Card>
      <AppText variant="title" weight="bold">
        نتيجة فحص Drive
      </AppText>
      {c.accountEmail ? <AppText>{c.accountEmail}</AppText> : null}
      <AppText>{`Changes API: ${c.changesApiAvailable ? 'يعمل' : 'لا يعمل'}`}</AppText>
      <AppText>{`مجلدات مشتركة: ${formatNumber(c.sharedFolderRoots)}${c.moreSharedFolderRoots ? '+' : ''}`}</AppText>
      {c.pendingPdfChangesPeek !== null ? <AppText>{`ملفات PDF تنتظر في التغييرات: ${formatNumber(c.pendingPdfChangesPeek)}`}</AppText> : null}
      {c.errors.map((e) => (
        <Banner key={e} tone="danger" message={e} />
      ))}
      <AppText weight="bold">آخر ملفات PDF</AppText>
      <View style={{ gap: spacing.xs }}>
        {c.latestPdfs.length ? (
          c.latestPdfs.map((f) => (
            <View key={f.driveFileId}>
              <AppText>{`${f.name} (${indexed(f.indexedStatus)})`}</AppText>
              <AppText variant="caption" color="textMuted">
                {when(f.createdAt)}
              </AppText>
            </View>
          ))
        ) : (
          <AppText color="textMuted">لا توجد ملفات.</AppText>
        )}
      </View>
    </Card>
  );
}

function SyncDetailsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { spacing } = useTheme();
  const sync = useSyncStatus(visible);
  const s = sync.data;
  const byStatus = s ? Object.entries(s.certificatesByStatus) : [];
  return (
    <Sheet visible={visible} title="تفاصيل المزامنة" onClose={onClose}>
      {sync.isPending ? (
        <LoadingState />
      ) : sync.isError ? (
        <ErrorState message={sync.error.message} onRetry={() => void sync.refetch()} />
      ) : s ? (
        <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: spacing.sm }}>
          <Badge text={s.runInProgress ? 'مزامنة تعمل الآن' : 'لا توجد مزامنة تعمل'} tone={s.runInProgress ? 'warning' : 'default'} />
          <AppText weight="bold">العمال والطابور</AppText>
          <AppText>{`عمال الاستخراج: ${formatNumber(s.activeExtractionWorkers)} / ${formatNumber(s.extractionWorkerLimit)}`}</AppText>
          <AppText>{`تنتظر إعادة المحاولة: ${formatNumber(s.pendingWaitingRetry)}`}</AppText>
          <AppText>{`أقدم شهادة في الانتظار: ${when(s.oldestPendingDiscoveredAt)}`}</AppText>
          {byStatus.length ? (
            <AppText>{byStatus.map(([k, n]) => `${CERTIFICATE_STATUS[k as CertificateStatus]?.label ?? k}: ${formatNumber(n)}`).join(' • ')}</AppText>
          ) : null}
          <AppText weight="bold">الفهرسة الأولى</AppText>
          <AppText>{`المرحلة: ${BASELINE_PHASE[s.baselinePhase] ?? s.baselinePhase}`}</AppText>
          <AppText>{`بدأت: ${when(s.baselineStartedAt)} • اكتملت: ${when(s.baselineCompletedAt)}`}</AppText>
          <AppText>{`مجلدات: ${formatNumber(s.baselineNodesListed)} • ملفات: ${formatNumber(s.baselineFilesListed)} • داخل النطاق: ${formatNumber(s.baselineFilesInScope)}`}</AppText>
          <AppText>{`الحد الفاصل للاستخراج: ${when(s.extractCutoff)}`}</AppText>
          <AppText weight="bold">التشغيل</AppText>
          <AppText>{`آخر تشغيل: ${when(s.lastRunStartedAt)} ← ${when(s.lastRunFinishedAt)}`}</AppText>
          <AppText>{`آخر مزامنة تغييرات: ${when(s.lastChangesSyncAt)} • رمز التغييرات ${s.changesTokenSaved ? 'محفوظ' : 'غير محفوظ'}`}</AppText>
          <AppText>{`مجلدات Drive: ${formatNumber(s.driveNodes)} (داخل النطاق ${formatNumber(s.driveNodesInScope)}) • جذور مشتركة: ${formatNumber(s.sharedRoots)} • تنتظر الفحص: ${formatNumber(s.foldersAwaitingScan)}`}</AppText>
          <AppText weight="bold">Drive API</AppText>
          <AppText>{`طلبات Drive: ${formatNumber(s.driveApi.requests)} • إعادة: ${formatNumber(s.driveApi.retries)} • تقييد: ${formatNumber(s.driveApi.throttled)} • أخطاء: ${formatNumber(s.driveApi.failures)}`}</AppText>
          {s.driveApi.lastFailure ? <Banner tone="warning" message={s.driveApi.lastFailure} /> : null}
          {s.lastError ? <Banner tone="danger" message={`${s.lastError} (${when(s.lastErrorAt)}، ${formatNumber(s.consecutiveFailures)} مرات متتالية)`} /> : null}
        </ScrollView>
      ) : null}
    </Sheet>
  );
}
