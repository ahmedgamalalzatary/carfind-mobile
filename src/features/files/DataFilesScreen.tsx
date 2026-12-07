// Data files (contract 8.1, 2): the historical sightings that sorting searches.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { FlatList, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { ActionBar, AppText, Badge, Banner, Card, DetailsBox, DropZone, EmptyState, ErrorState, InfoChips, LabeledSwitch, LoadingState, SectionHeader, TextField, ThemedRefreshControl, useConfirm, useToast } from '@/components/ui';
import { useMyPermissions } from '@/features/auth/queries';
import { formatDateTime, formatNumber } from '@/lib/format';
import { exportFileName, MIME } from '@/lib/files';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { appendToDataFile, deleteDataFile, downloadDataFile, reorderDataFiles, toggleDataFile, uploadDataFile } from './api';
import { useExport } from './ExportSheet';
import { fileKeys, useDataFiles, useImportStatus } from './queries';
import {
  baseName,
  DATA_FILE_RULES,
  dataFileAccess,
  IMPORT_STATUS_LABELS,
  importOutcome,
  isImporting,
  moveFile,
  quotaInfo,
  type DataFile,
  type DataFileAccess,
  type WatchedImport,
} from './rules';
import { UploadSheet } from './UploadSheet';

export function DataFilesScreen() {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const startExport = useExport();
  const queryClient = useQueryClient();
  const user = useSession((s) => s.session?.user);
  const permissions = useMyPermissions();
  const files = useDataFiles();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [appendTo, setAppendTo] = useState<DataFile | null>(null);
  const [password, setPassword] = useState('');
  const [watched, setWatched] = useState<WatchedImport | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const importState = useImportStatus(watched);
  const outcome = watched && importState.data ? importOutcome(watched, importState.data) : null;
  const waiting = watched !== null && !outcome?.done;
  const reported = useRef<WatchedImport | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: fileKeys.dataFiles });

  // Tell the user once, when the watched import ends.
  useEffect(() => {
    if (!watched || !outcome?.done || reported.current === watched) return;
    reported.current = watched;
    if (outcome.ok) {
      toast.show(
        watched.kind === 'upload'
          ? `تم اعتماد ملف البيانات بنجاح (${formatNumber(outcome.rowCount)} لوحة)`
          : `تمت إضافة ${formatNumber(outcome.added)} لوحة إلى «${watched.name}».`,
        'success',
      );
    } else {
      toast.show(outcome.error ? `تعذّر استيراد الملف: ${outcome.error}` : 'تعذّر استيراد الملف.', 'error');
    }
    void queryClient.invalidateQueries({ queryKey: fileKeys.dataFiles });
  }, [watched, outcome, toast, queryClient]);

  if (files.isPending) return <LoadingState />;
  if (files.isError) return <ErrorState message={files.error.message} onRetry={() => void files.refetch()} />;
  if (!user) return null;

  const { header, items } = files.data;
  const ordered = [...items].sort((a, b) => a.sortOrder - b.sortOrder);
  const quota = quotaInfo(header);
  const canUpload = permissions.data?.canUploadDataFiles ?? false;
  const full = quota.level === 'full';
  const accessOf = (file: DataFile) => dataFileAccess(file, user, permissions.data);
  // A field user reorders only their own files (backend ReorderAsync); admins reorder all.
  const reorderable = user.role === 'User' ? ordered.filter((f) => accessOf(f).canManage) : ordered;

  const act = async (id: string, work: () => Promise<unknown>, done?: string) => {
    setBusyId(id);
    try {
      await work();
      if (done) toast.show(done, 'success');
      await refresh();
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const move = (file: DataFile, direction: 'up' | 'down') => {
    const order = moveFile(reorderable, file.id, direction);
    if (order) void act(file.id, () => reorderDataFiles(api(), order));
  };

  const remove = (file: DataFile) => {
    void confirm({
      title: 'حذف ملف البيانات؟',
      message: `سيُحذف «${file.fileName}» وكل لوحاته (${formatNumber(file.rowCount)}) نهائياً، ولن يدخل في الفرز بعد ذلك.`,
      confirmLabel: 'حذف',
      destructive: true,
    }).then((yes) => {
      if (yes) void act(file.id, () => deleteDataFile(api(), file.id), 'جارٍ حذف الملف وبياناته.');
    });
  };

  return (
    <>
      <FlatList
        data={ordered}
        keyExtractor={(f) => f.id}
        refreshControl={<ThemedRefreshControl refreshing={files.isRefetching} onRefresh={() => void files.refetch()} />}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <Card>
              <SectionHeader
                title={header.groupName}
                subtitle={`${formatNumber(header.totalFilesCount)} ملف • ${formatNumber(header.groupTotalRows)} لوحة`}
                icon="database-outline"
                tone="info"
              />
              <AppText variant="label" color="textMuted">{`لوحاتك أنت: ${formatNumber(header.currentUserRows)}`}</AppText>
              <View style={{ gap: spacing.xs }}>
                {quota.level !== 'unlimited' ? (
                  <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceRaised, overflow: 'hidden' }}>
                    <View
                      style={{
                        height: '100%',
                        width: `${quota.fraction * 100}%`,
                        backgroundColor: full ? colors.danger : quota.level === 'low' ? colors.warning : colors.primary,
                      }}
                    />
                  </View>
                ) : null}
                <AppText variant="label" color={full ? 'danger' : quota.level === 'low' ? 'warning' : 'text'} weight="bold">
                  {quota.text}
                </AppText>
              </View>
            </Card>
            {full ? (
              <Banner tone="danger" message="امتلأت السعة. لا يمكن رفع ملفات أو إضافة صفوف حتى يرفع المشرف الحد أو تحذف ملفات." />
            ) : quota.level === 'low' ? (
              <Banner tone="warning" message={`السعة قاربت على الامتلاء: يتبقى ${formatNumber(header.remainingRows ?? 0)} صف.`} />
            ) : null}
            {canUpload ? (
              <DropZone label="رفع ملف بيانات" hint="Excel أو CSV، ليبحث فيه الفرز" onPress={() => setUploadOpen(true)} disabled={full || waiting} />
            ) : null}
            {waiting && watched ? (
              <Banner tone="info" message={`جارٍ استيراد «${watched.name}»… سنخبرك عند الانتهاء.`} />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            title="لا توجد ملفات بيانات"
            hint={canUpload ? 'ارفع ملف Excel فيه اللوحات التي رصدها فريقك ليبحث فيها الفرز.' : 'يرفع المشرف ملفات البيانات لمجموعتك.'}
          />
        }
        renderItem={({ item, index }) => (
          <DataFileCard
            file={item}
            access={accessOf(item)}
            busy={busyId === item.id}
            canMoveUp={reorderable.includes(item) && reorderable.indexOf(item) > 0}
            canMoveDown={reorderable.includes(item) && reorderable.indexOf(item) < reorderable.length - 1}
            canAppend={!full && !waiting}
            position={index + 1}
            onToggle={() => void act(item.id, () => toggleDataFile(api(), item.id))}
            onMove={(direction) => move(item, direction)}
            onAppend={() => setAppendTo(item)}
            onDownload={() =>
              startExport(
                `تنزيل «${item.fileName}»`,
                exportFileName(baseName(item.fileName), 'xlsx'),
                (target, signal) => downloadDataFile(api(), item.id, target, signal),
                MIME.xlsx,
              )
            }
            onDelete={() => remove(item)}
          />
        )}
      />

      <UploadSheet
        visible={uploadOpen}
        title="رفع ملف بيانات"
        rules={DATA_FILE_RULES}
        onClose={() => {
          setUploadOpen(false);
          setPassword('');
        }}
        extra={
          <TextField
            label="كلمة مرور الملف (إن كان محمياً)"
            value={password}
            onChangeText={setPassword}
            secure
            ltr
            autoCapitalize="none"
          />
        }
        run={async ({ fileUri, onProgress, signal }) => {
          const id = await uploadDataFile(api(), { fileUri, password, onProgress, signal });
          setWatched({ id, kind: 'upload', name: decodeURIComponent(fileUri.split('/').at(-1) ?? '') });
          setPassword('');
          await refresh();
        }}
      />

      <UploadSheet
        visible={appendTo !== null}
        title={appendTo ? `إضافة صفوف إلى «${appendTo.fileName}»` : ''}
        rules={DATA_FILE_RULES}
        renameable={false}
        submitLabel="إضافة"
        onClose={() => setAppendTo(null)}
        run={async ({ fileUri, onProgress, signal }) => {
          if (!appendTo) return;
          await appendToDataFile(api(), appendTo.id, { fileUri, onProgress, signal });
          setWatched({
            id: appendTo.id,
            kind: 'append',
            name: appendTo.fileName,
            before: { rowCount: appendTo.rowCount, importError: null },
          });
          await refresh();
        }}
      />
    </>
  );
}

function DataFileCard({
  file,
  access,
  busy,
  canMoveUp,
  canMoveDown,
  canAppend,
  position,
  onToggle,
  onMove,
  onAppend,
  onDownload,
  onDelete,
}: {
  file: DataFile;
  access: DataFileAccess;
  busy: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canAppend: boolean;
  position: number;
  onToggle: () => void;
  onMove: (direction: 'up' | 'down') => void;
  onAppend: () => void;
  onDownload: () => void;
  onDelete: () => void;
}) {
  const { spacing } = useTheme();
  const importing = isImporting(file.importStatus);
  const failed = file.importStatus === 'Failed';
  const ready = file.importStatus === 'Completed';

  return (
    <Card tone={failed ? 'danger' : 'default'} accessibilityLabel={`ملف ${file.fileName}`}>
      <SectionHeader
        title={file.fileName}
        subtitle={`${formatNumber(file.rowCount)} لوحة`}
        icon="file-excel-outline"
        tone={failed ? 'danger' : importing ? 'warning' : 'primary'}
        trailing={<Badge text={IMPORT_STATUS_LABELS[file.importStatus]} tone={failed ? 'danger' : importing ? 'warning' : 'success'} />}
      />
      <InfoChips
        items={[
          { icon: 'sort-numeric-ascending', text: `الترتيب ${formatNumber(position)}`, tone: 'info' },
          { icon: 'account-outline', text: access.mine ? 'مرفوع بواسطتك' : `رفعه ${file.ownerName}` },
          { icon: 'clock-outline', text: formatDateTime(file.createdAt), tone: 'neutral' },
        ]}
      />
      {access.readOnly || access.sortBlocked || file.requiresPassword ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {access.readOnly ? <Badge text="للقراءة فقط" icon="eye-outline" /> : null}
          {access.sortBlocked ? <Badge text="غير مسموح لك بالفرز عليه" tone="danger" icon="cancel" /> : null}
          {file.requiresPassword ? <Badge text="محمي بكلمة مرور" tone="warning" icon="lock-outline" /> : null}
        </View>
      ) : null}
      <DetailsBox>
        <LabeledSwitch
          label="يدخل في الفرز"
          accessibilityLabel={`يدخل في الفرز: ${file.fileName}`}
          value={file.isActiveForFiltering}
          onChange={onToggle}
          disabled={!access.canManage || !ready || busy}
        />
      </DetailsBox>
      {access.canManage ? (
        <ActionBar
          actions={[
            { label: 'أعلى', icon: 'arrow-up-bold-outline', tone: 'teal', accessibilityHint: 'يقدّمه في ترتيب الفرز', disabled: !canMoveUp || busy, onPress: () => onMove('up') },
            { label: 'أسفل', icon: 'arrow-down-bold-outline', tone: 'teal', accessibilityHint: 'يؤخّره في ترتيب الفرز', disabled: !canMoveDown || busy, onPress: () => onMove('down') },
            { label: 'إضافة صفوف', icon: 'table-row-plus-after', disabled: !ready || !canAppend || busy, onPress: onAppend },
            { label: 'تنزيل', icon: 'download-outline', tone: 'info', disabled: !ready || busy, onPress: onDownload },
            { label: 'حذف', icon: 'trash-can-outline', tone: 'danger', disabled: importing || busy, onPress: onDelete },
          ]}
        />
      ) : null}
    </Card>
  );
}
