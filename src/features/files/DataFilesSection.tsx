// "بيانات الفرز" (contract 8.1, 2): the historical sightings that sorting searches, as the first app's
// folding card on the sorting page. Each file: in or out of sorting, its place in the order, delete,
// download, add rows. What the user may do follows the server's rules (dataFileAccess).
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Animated, Pressable, Switch, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Badge, Banner, Button, CollapsibleCard, ErrorState, Icon, IconButton, LoadingState, useConfirm, useToast, type IconName } from '@/components/ui';
import { useMyPermissions } from '@/features/auth/queries';
import { exportFileName, MIME } from '@/lib/files';
import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { appendToDataFile, deleteDataFile, downloadDataFile, reorderDataFiles, toggleDataFile, type DataFilesList } from './api';
import { DragHandle } from './DragHandle';
import { useExport } from './ExportSheet';
import type { DataFileImports } from './imports';
import { fileKeys, useDataFiles } from './queries';
import {
  baseName,
  DATA_FILE_RULES,
  dataFileAccess,
  dropIndex,
  IMPORT_STATUS_LABELS,
  isImporting,
  moveFileTo,
  quotaInfo,
  type DataFile,
  type DataFileAccess,
} from './rules';
import { UploadSheet } from './UploadSheet';

const GAP = 10;

type Drag = { id: string; from: number; to: number };

export function DataFilesSection({ open, onToggle, imports }: { open: boolean; onToggle: () => void; imports: DataFileImports }) {
  const { spacing } = useTheme();
  const files = useDataFiles();
  const header = files.data?.header;

  return (
    <CollapsibleCard
      title="بيانات الفرز"
      subtitle={
        header
          ? `${formatNumber(header.totalFilesCount)} ملف • ${formatNumber(header.groupTotalRows)} لوحة`
          : files.isError
            ? 'تعذّر تحميل ملفات البيانات'
            : 'جارٍ التحميل…'
      }
      icon="text-box-check-outline"
      open={open}
      onToggle={() => {
        tick.light();
        onToggle();
      }}
    >
      {files.isPending ? <LoadingState /> : null}
      {files.isError ? <ErrorState message={files.error.message} onRetry={() => void files.refetch()} /> : null}
      {files.data ? (
        <View style={{ gap: spacing.md }}>
          <FilesBody list={files.data} imports={imports} refreshing={files.isRefetching} onRefresh={() => void files.refetch()} />
        </View>
      ) : null}
    </CollapsibleCard>
  );
}

function FilesBody({ list, imports, refreshing, onRefresh }: { list: DataFilesList; imports: DataFileImports; refreshing: boolean; onRefresh: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const startExport = useExport();
  const queryClient = useQueryClient();
  const user = useSession((s) => s.session?.user);
  const permissions = useMyPermissions();
  const [appendTo, setAppendTo] = useState<DataFile | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [drag, setDrag] = useState<Drag | null>(null);
  const [dragY] = useState(() => new Animated.Value(0));
  if (!user) return null;

  const { header } = list;
  const quota = quotaInfo(header);
  const full = quota.level === 'full';
  const quotaColor = full ? 'danger' : quota.level === 'low' ? 'warning' : 'primary';
  const accessOf = (file: DataFile) => dataFileAccess(file, user, permissions.data);
  const ordered = [...list.items].sort((a, b) => a.sortOrder - b.sortOrder);
  // A field user reorders only their own files (backend ReorderAsync); admins reorder all.
  const movable = user.role === 'User' ? ordered.filter((f) => accessOf(f).canManage) : ordered;

  const act = async (id: string, work: () => Promise<unknown>, done?: string) => {
    setBusyId(id);
    try {
      await work();
      if (done) toast.show(done, 'success');
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      // Also after a refusal: the list goes back to what the server holds.
      await imports.refresh();
      setBusyId(null);
    }
  };

  const moveTo = (file: DataFile, to: number) => {
    const order = moveFileTo(movable, file.id, to);
    if (!order) return;
    const places = new Map(order.map((o) => [o.id, o.sortOrder]));
    // Shown at once; the server's list follows.
    queryClient.setQueryData<DataFilesList>(fileKeys.dataFiles, (old) =>
      old ? { ...old, items: old.items.map((f) => ({ ...f, sortOrder: places.get(f.id) ?? f.sortOrder })) } : old,
    );
    void act(file.id, () => reorderDataFiles(api(), order));
  };

  const remove = (file: DataFile) => {
    void confirm({
      title: 'حذف ملف البيانات',
      itemName: file.fileName,
      message: `هل أنت متأكد من حذف هذا الملف وكل لوحاته (${formatNumber(file.rowCount)}) نهائياً من قاعدة بيانات الفرز؟`,
      destructive: true,
    }).then((yes) => {
      if (yes) void act(file.id, () => deleteDataFile(api(), file.id), 'جارٍ حذف الملف وبياناته.');
    });
  };

  const movableHeights = movable.map((f) => heights[f.id] ?? 0);
  /** How far the cards passed by the dragged one step aside. */
  const shiftOf = (file: DataFile): number => {
    if (!drag || file.id === drag.id) return 0;
    const at = movable.indexOf(file);
    const by = (heights[drag.id] ?? 0) + GAP;
    if (at > drag.from && at <= drag.to) return -by;
    if (at < drag.from && at >= drag.to && at >= 0) return by;
    return 0;
  };

  return (
    <>
      <AppText variant="label" weight="bold">{`مجموعة: ${header.groupName} • إجمالي صفوف المجموعة: ${formatNumber(header.groupTotalRows)}`}</AppText>
      <View style={{ gap: spacing.xs }}>
        {quota.level !== 'unlimited' ? (
          <View style={{ height: 6, borderRadius: radius.pill, backgroundColor: colors.surfaceRaised, overflow: 'hidden' }}>
            <View style={{ height: '100%', width: `${quota.fraction * 100}%`, backgroundColor: colors[quotaColor] }} />
          </View>
        ) : null}
        <AppText variant="caption" weight="semibold" color={quota.level === 'ok' || quota.level === 'unlimited' ? 'textMuted' : quotaColor}>
          {quota.text}
        </AppText>
      </View>
      {full ? (
        <Banner tone="danger" message="امتلأت السعة. لا يمكن رفع ملفات أو إلحاق صفوف حتى يرفع المشرف الحد أو تحذف ملفات." />
      ) : quota.level === 'low' ? (
        <Banner tone="warning" message={`السعة قاربت على الامتلاء: يتبقى ${formatNumber(header.remainingRows ?? 0)} صف.`} />
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <IconButton icon="refresh" label="تحديث ملفات البيانات" onPress={onRefresh} disabled={refreshing} />
        <Tile icon="table" label="صفوف حسابك" value={header.currentUserRows} />
        <Tile icon="folder-outline" label="ملفات مرفوعة" value={header.totalFilesCount} />
      </View>

      {imports.waiting ? <Banner tone="info" message={`جارٍ استيراد «${imports.waiting.name}»… سنخبرك عند الانتهاء.`} /> : null}

      {ordered.length ? (
        <>
          <AppText variant="caption" color="textSubtle">
            اسحب = للترتيب • المفتاح يفعّل/يوقف الفرز • الأزرار تحت كل ملف
          </AppText>
          <View style={{ gap: GAP }}>
            {ordered.map((file) => {
              const place = movable.indexOf(file);
              const held = drag?.id === file.id;
              return (
                <Animated.View
                  key={file.id}
                  onLayout={({ nativeEvent }) => {
                    const { height } = nativeEvent.layout;
                    setHeights((h) => (h[file.id] === height ? h : { ...h, [file.id]: height }));
                  }}
                  style={{ zIndex: held ? 1 : 0, opacity: held ? 0.92 : 1, transform: [{ translateY: held ? dragY : shiftOf(file) }] }}
                >
                  <DataFileCard
                    file={file}
                    access={accessOf(file)}
                    busy={busyId === file.id}
                    canAppend={!full && !imports.waiting}
                    handle={
                      place >= 0 && movable.length > 1 ? (
                        <DragHandle
                          label={`ترتيب ${file.fileName}: ${place + 1} من ${movable.length}`}
                          disabled={busyId !== null}
                          onStep={(step) => moveTo(file, place + step)}
                          onStart={() => {
                            dragY.setValue(0);
                            setDrag({ id: file.id, from: place, to: place });
                          }}
                          onMove={(dy) => {
                            dragY.setValue(dy);
                            const to = dropIndex(movableHeights, GAP, place, dy);
                            if (drag && to !== drag.to) {
                              tick.selection();
                              setDrag({ ...drag, to });
                            }
                          }}
                          onEnd={(dy) => {
                            setDrag(null);
                            if (dy !== null) moveTo(file, dropIndex(movableHeights, GAP, place, dy));
                          }}
                        />
                      ) : null
                    }
                    onToggle={() => {
                      tick.light();
                      void act(file.id, () => toggleDataFile(api(), file.id));
                    }}
                    onAppend={() => setAppendTo(file)}
                    onDownload={() =>
                      startExport(
                        `تنزيل «${file.fileName}»`,
                        exportFileName(baseName(file.fileName), 'xlsx'),
                        (target, signal) => downloadDataFile(api(), file.id, target, signal),
                        MIME.xlsx,
                      )
                    }
                    onDelete={() => remove(file)}
                    onReadOnly={() =>
                      toast.show(`ملف «${file.fileName}» متاح للمطابقة والفرز فقط. لا تملك صلاحية تنزيله أو تعديله لأنه تابع لمستخدم آخر.`, 'info')
                    }
                  />
                </Animated.View>
              );
            })}
          </View>
        </>
      ) : (
        <AppText variant="label" color="textMuted" align="center" style={{ paddingVertical: spacing.lg }}>
          لا توجد ملفات بيانات حالياً
        </AppText>
      )}

      <UploadSheet
        visible={appendTo !== null}
        title={appendTo ? `إلحاق صفوف بملف «${appendTo.fileName}»` : ''}
        rules={DATA_FILE_RULES}
        renameable={false}
        submitLabel="إضافة"
        onClose={() => setAppendTo(null)}
        run={async ({ fileUri, onProgress, signal }) => {
          if (!appendTo) return;
          await appendToDataFile(api(), appendTo.id, { fileUri, onProgress, signal });
          imports.watch({ id: appendTo.id, kind: 'append', name: appendTo.fileName, before: { rowCount: appendTo.rowCount, importError: null } });
          await imports.refresh();
        }}
      />
    </>
  );
}

function Tile({ icon, label, value }: { icon: IconName; label: string; value: number }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${formatNumber(value)}`}
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        padding: spacing.sm + 2,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <Icon name={icon} size={18} color="textMuted" />
      <View style={{ flex: 1 }}>
        <AppText variant="caption" color="textMuted" numberOfLines={1}>
          {label}
        </AppText>
        <AppText variant="label" weight="bold" numberOfLines={1} adjustsFontSizeToFit>
          {formatNumber(value)}
        </AppText>
      </View>
    </View>
  );
}

function DataFileCard({
  file,
  access,
  busy,
  canAppend,
  handle,
  onToggle,
  onAppend,
  onDownload,
  onDelete,
  onReadOnly,
}: {
  file: DataFile;
  access: DataFileAccess;
  busy: boolean;
  canAppend: boolean;
  handle: React.ReactNode;
  onToggle: () => void;
  onAppend: () => void;
  onDownload: () => void;
  onDelete: () => void;
  onReadOnly: () => void;
}) {
  const { colors, radius, spacing, shadows } = useTheme();
  const importing = isImporting(file.importStatus);
  const failed = file.importStatus === 'Failed';
  const ready = file.importStatus === 'Completed';

  return (
    <View
      accessibilityLabel={`ملف ${file.fileName}`}
      style={{
        gap: spacing.sm + 2,
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1.2,
        borderColor: failed ? `${colors.danger}80` : colors.border,
        backgroundColor: colors.surface,
        boxShadow: shadows.card,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1, gap: spacing.xxs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <AppText variant="label" weight="bold" numberOfLines={1} style={{ flexShrink: 1 }}>
              {file.fileName}
            </AppText>
            {access.readOnly ? <Icon name="lock-outline" size={14} color="textSubtle" /> : null}
          </View>
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {`${formatNumber(file.rowCount)} لوحة • ${access.mine ? 'مرفوع بواسطتك' : file.ownerName}`}
          </AppText>
          {!ready || file.requiresPassword ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {!ready ? <Badge text={IMPORT_STATUS_LABELS[file.importStatus]} tone={failed ? 'danger' : 'warning'} icon={failed ? 'alert-circle-outline' : 'timer-sand'} /> : null}
              {file.requiresPassword ? <Badge text="محمي بكلمة مرور" tone="warning" icon="lock-outline" /> : null}
            </View>
          ) : null}
        </View>
        <View style={{ alignItems: 'center' }}>
          <Switch
            accessibilityLabel={`يدخل في الفرز: ${file.fileName}`}
            value={file.isActiveForFiltering && !access.sortBlocked}
            onValueChange={onToggle}
            disabled={!access.canManage || !ready || busy}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.border}
          />
          <AppText variant="caption" weight="semibold" color={access.sortBlocked ? 'danger' : 'textMuted'}>
            {access.sortBlocked ? 'غير مصرح' : 'فرز'}
          </AppText>
        </View>
        {handle}
      </View>

      {access.sortBlocked ? <Strip tone="danger" icon="lock-outline" text="غير مصرح بالفرز ضد هذا الملف من المشرف" onPress={onReadOnly} /> : null}
      {access.canManage ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <FileButton label="حذف" icon="trash-can-outline" tone="danger" disabled={importing || busy} onPress={onDelete} />
          <FileButton label="تنزيل" icon="download" disabled={!ready || busy} onPress={onDownload} />
          <FileButton label="إلحاق" icon="arrow-up" disabled={!ready || !canAppend || busy} onPress={onAppend} />
        </View>
      ) : access.sortBlocked ? null : (
        <Strip tone="primary" icon="shield-check" text="ملف بيانات معتمد للمطابقة والفرز (للقراءة فقط)" onPress={onReadOnly} />
      )}
    </View>
  );
}

function FileButton({ label, icon, tone, disabled, onPress }: { label: string; icon: IconName; tone?: 'danger'; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  if (!tone) {
    return <Button label={label} icon={icon} size="sm" variant="secondary" disabled={disabled} onPress={onPress} style={{ flex: 1, borderWidth: 1.2, borderColor: `${colors.primary}66` }} />;
  }
  return <Button label={label} icon={icon} size="sm" variant="dangerOutline" disabled={disabled} onPress={onPress} style={{ flex: 1 }} />;
}

/** What this file is for someone who may not change it; a tap says why. */
function Strip({ tone, icon, text, onPress }: { tone: 'primary' | 'danger'; icon: IconName; text: string; onPress: () => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      onPress={() => {
        tick.light();
        onPress();
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.sm,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: `${colors[tone]}40`,
        backgroundColor: tone === 'danger' ? colors.dangerSoft : colors.primarySoft,
      }}
    >
      <Icon name={icon} size={15} color={tone} />
      <AppText variant="caption" weight="bold" color={tone} style={{ flexShrink: 1 }}>
        {text}
      </AppText>
    </Pressable>
  );
}
