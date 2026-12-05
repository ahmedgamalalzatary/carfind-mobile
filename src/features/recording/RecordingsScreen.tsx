// Recordings list (contract 6): search, status filters with counts, and every action on a recording;
// multi-select to delete or save several audio files; delete all. A second tab holds the archive.
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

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
  SearchBox,
  ThemedRefreshControl,
  useConfirm,
  useToast,
} from '@/components/ui';
import { useExport } from '@/features/files/ExportSheet';
import { downloadTarget } from '@/features/files/pick';
import { exportFileName, MIME, saveFilesToDevice } from '@/lib/files';
import { formatDateTime, formatDuration, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { deleteAllRecordings, deleteRecording, downloadRecordingAudio, exportRecording, retryRecording } from './api';
import { refreshRecordings, useRecordings } from './queries';
import { ArchiveTab } from './ArchiveTab';
import { AppendSheet, DetailsSheet, EditPlaceSheet, PlayerSheet } from './RecordingSheets';
import { countRecordings, filterRecordings, isProcessing, RECORDING_STATUS, type RecordingFilter, type RecordingSummary } from './rules';

const FILTERS: { value: RecordingFilter; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'completed', label: 'تم' },
  { value: 'pending', label: 'قيد الانتظار' },
  { value: 'failed', label: 'فشل' },
];

type SheetState = { kind: 'details' | 'edit' | 'append' | 'play'; recording: RecordingSummary } | null;

function RecordingsList() {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const startExport = useExport();
  const queryClient = useQueryClient();
  const recordings = useRecordings();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RecordingFilter>('all');
  const [sheet, setSheet] = useState<SheetState>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  if (recordings.isPending) return <LoadingState />;
  if (recordings.isError) return <ErrorState message={recordings.error.message} onRetry={() => void recordings.refetch()} />;

  const list = recordings.data;
  const counts = countRecordings(list);
  const shown = filterRecordings(list, search, filter);
  const toggle = (id: string) => setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const refresh = () => void refreshRecordings(queryClient);

  const run = async (action: () => Promise<unknown>, done: string) => {
    try {
      await action();
      toast.show(done, 'success');
      refresh();
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    }
  };

  const remove = (r: RecordingSummary) =>
    void confirm({
      title: 'حذف التسجيل؟',
      message: `يُحذف «${r.displayName}» ولوحاته وصوته نهائياً.`,
      confirmLabel: 'حذف',
      destructive: true,
    }).then((yes) => {
      if (yes) void run(() => deleteRecording(api(), r.id), 'تم حذف التسجيل.');
    });

  const removeSelected = () => {
    const targets = list.filter((r) => selected.includes(r.id));
    void confirm({
      title: `حذف ${formatNumber(targets.length)} تسجيل؟`,
      message: 'تُحذف التسجيلات المحددة ولوحاتها وأصواتها نهائياً. ما زال قيد التفريغ لا يُحذف.',
      confirmLabel: 'حذف',
      destructive: true,
    }).then(async (yes) => {
      if (!yes) return;
      let deleted = 0;
      for (const r of targets) {
        if (isProcessing(r.status)) continue;
        try {
          await deleteRecording(api(), r.id);
          deleted += 1;
        } catch {
          // Counted below as not deleted.
        }
      }
      toast.show(
        deleted === targets.length ? `تم حذف ${formatNumber(deleted)} تسجيل.` : `حُذف ${formatNumber(deleted)} من ${formatNumber(targets.length)}.`,
        deleted === targets.length ? 'success' : 'info',
      );
      setSelected([]);
      setSelecting(false);
      refresh();
    });
  };

  const removeAll = () =>
    void confirm({
      title: 'حذف كل التسجيلات؟',
      message: 'تُحذف كل تسجيلاتك ولوحاتها وأصواتها نهائياً.',
      confirmLabel: 'حذف الكل',
      destructive: true,
    }).then(async (yes) => {
      if (!yes) return;
      try {
        const count = await deleteAllRecordings(api());
        toast.show(count ? `تم حذف ${formatNumber(count)} تسجيل.` : 'لا توجد تسجيلات للحذف.', 'success');
        refresh();
      } catch (error) {
        toast.show(toApiError(error).message, 'error');
      }
    });

  /** Downloads the audio of several recordings, then saves them together. */
  const saveAudio = async (targets: RecordingSummary[]) => {
    const withAudio = targets.filter((r) => r.isRecord);
    if (!withAudio.length) return toast.show('لا توجد ملفات صوتية في هذا الاختيار.', 'info');
    setSaving(true);
    try {
      const files = [];
      for (const r of withAudio) {
        const name = exportFileName(r.displayName, 'm4a');
        files.push({ uri: await downloadRecordingAudio(api(), r.id, downloadTarget(name)), name, mimeType: MIME.m4a });
      }
      const saved = await saveFilesToDevice(files);
      if (saved) toast.show(`تم حفظ ${formatNumber(saved)} ملف صوتي.`, 'success');
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const chip = (selectedChip: boolean) => ({
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: selectedChip ? colors.primary : colors.border,
    backgroundColor: selectedChip ? colors.primarySoft : colors.surface,
  });

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={shown}
        keyExtractor={(r) => r.id}
        refreshControl={<ThemedRefreshControl refreshing={recordings.isRefetching} onRefresh={() => void recordings.refetch()} />}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: spacing.sm }}>
            <SearchBox onSearch={setSearch} placeholder="بحث باسم التسجيل" />
            <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {FILTERS.map((f) => (
                <Pressable
                  key={f.value}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: filter === f.value }}
                  accessibilityLabel={`${f.label} (${counts[f.value]})`}
                  onPress={() => setFilter(f.value)}
                  style={chip(filter === f.value)}
                >
                  <AppText variant="label" color={filter === f.value ? 'primary' : 'textMuted'}>
                    {`${f.label} (${formatNumber(counts[f.value])})`}
                  </AppText>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <Button
                label={selecting ? 'إلغاء التحديد' : 'تحديد تسجيلات'}
                size="sm"
                variant="ghost"
                onPress={() => {
                  setSelecting((v) => !v);
                  setSelected([]);
                }}
              />
              {selecting ? (
                <>
                  <Button label={`حذف المحدد (${formatNumber(selected.length)})`} size="sm" variant="danger" disabled={!selected.length} onPress={removeSelected} />
                  <Button
                    label="حفظ صوت المحدد"
                    size="sm"
                    variant="secondary"
                    disabled={!selected.length}
                    loading={saving}
                    onPress={() => void saveAudio(list.filter((r) => selected.includes(r.id)))}
                  />
                </>
              ) : (
                <>
                  <Button label="تنزيل كل الأصوات" size="sm" variant="secondary" loading={saving} disabled={!list.length} onPress={() => void saveAudio(list)} />
                  <Button label="حذف الكل" size="sm" variant="danger" disabled={!list.length} onPress={removeAll} />
                </>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={
          list.length ? (
            <EmptyState title="لا توجد نتائج" hint="غيّر البحث أو الفلتر." />
          ) : (
            <EmptyState title="لا توجد تسجيلات بعد" hint="سجّل من تبويب «التسجيل»، وبعد التفريغ يظهر التسجيل هنا." />
          )
        }
        renderItem={({ item }) => {
          const status = RECORDING_STATUS[item.status];
          const busy = isProcessing(item.status);
          const isSelected = selected.includes(item.id);
          return (
            <Card accessibilityLabel={`تسجيل ${item.displayName}`}>
              <Pressable
                accessibilityRole={selecting ? 'checkbox' : 'button'}
                accessibilityState={selecting ? { checked: isSelected } : undefined}
                accessibilityLabel={selecting ? `تحديد ${item.displayName}` : `تفاصيل ${item.displayName}`}
                onPress={() => (selecting ? toggle(item.id) : setSheet({ kind: 'details', recording: item }))}
                style={{ gap: spacing.xs }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  {selecting ? <AppText weight="bold">{isSelected ? '☑' : '☐'}</AppText> : null}
                  <AppText weight="bold" style={{ flex: 1 }}>
                    {item.displayName}
                  </AppText>
                  {!item.isRecord ? <Badge text="تشييك يدوي" /> : null}
                  <Badge text={status.label} tone={status.tone} />
                </View>
                <AppText>{`${formatNumber(item.totalPlates)} لوحة • ${formatNumber(item.matchedCount)} مطلوبة • ${formatNumber(item.unmatchedCount)} سليمة`}</AppText>
                <AppText color="textMuted">
                  {`${item.durationSeconds !== null ? `المدة ${formatDuration(item.durationSeconds)} • ` : ''}نقاط الموقع ${formatNumber(item.totalGpsPoints)}`}
                </AppText>
                <AppText variant="caption" color="textMuted">
                  {formatDateTime(item.startedAt)}
                </AppText>
              </Pressable>
              {!selecting ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  <Button
                    label="اللوحات"
                    size="sm"
                    variant="secondary"
                    onPress={() => router.push({ pathname: '/recording-plates', params: { id: item.id, name: item.displayName } })}
                  />
                  {item.isRecord ? (
                    <Button
                      label="إعادة التفريغ"
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onPress={() => void run(() => retryRecording(api(), item.id), 'بدأت إعادة التفريغ.')}
                    />
                  ) : null}
                  <Button
                    label="Excel"
                    size="sm"
                    variant="secondary"
                    onPress={() =>
                      startExport(`تصدير «${item.displayName}»`, exportFileName(item.displayName, 'xlsx'), (target, signal) =>
                        exportRecording(api(), item.id, target, signal),
                      MIME.xlsx)
                    }
                  />
                  <Button label="تعديل الحي والشارع" size="sm" variant="ghost" disabled={busy} onPress={() => setSheet({ kind: 'edit', recording: item })} />
                  <Button label="إضافة لملف بيانات" size="sm" variant="ghost" onPress={() => setSheet({ kind: 'append', recording: item })} />
                  {item.isRecord ? (
                    <>
                      <Button label="تشغيل الصوت" size="sm" variant="ghost" onPress={() => setSheet({ kind: 'play', recording: item })} />
                      <Button
                        label="تنزيل الصوت"
                        size="sm"
                        variant="ghost"
                        onPress={() =>
                          startExport(`صوت «${item.displayName}»`, exportFileName(item.displayName, 'm4a'), (target, signal) =>
                            downloadRecordingAudio(api(), item.id, target, signal),
                          MIME.m4a)
                        }
                      />
                    </>
                  ) : null}
                  <Button label="حذف" size="sm" variant="danger" disabled={busy} onPress={() => remove(item)} />
                </View>
              ) : null}
            </Card>
          );
        }}
      />

      <DetailsSheet recording={sheet?.kind === 'details' ? sheet.recording : null} onClose={() => setSheet(null)} />
      <EditPlaceSheet recording={sheet?.kind === 'edit' ? sheet.recording : null} onClose={() => setSheet(null)} />
      <AppendSheet
        key={sheet?.kind === 'append' ? sheet.recording.id : 'none'}
        recording={sheet?.kind === 'append' ? sheet.recording : null}
        onClose={() => setSheet(null)}
      />
      {sheet?.kind === 'play' ? <PlayerSheet key={sheet.recording.id} recording={sheet.recording} onClose={() => setSheet(null)} /> : null}
    </View>
  );
}

type Tab = 'recordings' | 'archive';

export function RecordingsScreen() {
  const { colors, radius, spacing } = useTheme();
  const [tab, setTab] = useState<Tab>('recordings');
  const tabs = [
    ['recordings', 'التسجيلات'],
    ['archive', 'تفريغ اللوحات المسجلة'],
  ] as const;
  return (
    <View style={{ flex: 1 }}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.lg, paddingBottom: 0 }}>
        {tabs.map(([value, label]) => (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === value }}
            onPress={() => setTab(value)}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: spacing.sm,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: tab === value ? colors.primary : colors.border,
              backgroundColor: tab === value ? colors.primarySoft : colors.surface,
            }}
          >
            <AppText weight="bold" color={tab === value ? 'primary' : 'textMuted'}>
              {label}
            </AppText>
          </Pressable>
        ))}
      </View>
      {tab === 'recordings' ? <RecordingsList /> : <ArchiveTab />}
    </View>
  );
}
