// Recordings list (contract 6): search, status filters with counts, and every action on a recording;
// multi-select to delete or save several audio files; delete all. A second tab holds the archive.
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { ActionBar, Badge, Card, CheckMark, Choices, EmptyState, ErrorState, FilterChips, InfoChips, LoadingState, MetricStrip, SearchBox, SectionHeader, SelectionBar, ThemedRefreshControl, useConfirm, useToast } from '@/components/ui';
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
  const { spacing } = useTheme();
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
  const switchSelecting = () => {
    setSelecting((v) => !v);
    setSelected([]);
  };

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
            <FilterChips options={FILTERS.map((x) => ({ ...x, count: counts[x.value] }))} value={filter} onChange={setFilter} />
            {selecting ? (
              <SelectionBar text={`${formatNumber(selected.length)} محدد`}>
                <ActionBar
                  actions={[
                    {
                      label: 'حفظ الصوت',
                      accessibilityLabel: 'حفظ صوت المحدد',
                      icon: 'download',
                      disabled: !selected.length,
                      loading: saving,
                      onPress: () => void saveAudio(list.filter((r) => selected.includes(r.id))),
                    },
                    {
                      label: 'حذف',
                      accessibilityLabel: `حذف المحدد (${formatNumber(selected.length)})`,
                      icon: 'trash-can-outline',
                      tone: 'danger',
                      disabled: !selected.length,
                      onPress: removeSelected,
                    },
                    { label: 'إلغاء', accessibilityLabel: 'إلغاء التحديد', icon: 'close', tone: 'neutral', onPress: switchSelecting },
                  ]}
                />
              </SelectionBar>
            ) : (
              <ActionBar
                actions={[
                  { label: 'تحديد', accessibilityLabel: 'تحديد تسجيلات', icon: 'checkbox-multiple-marked-outline', onPress: switchSelecting },
                  {
                    label: 'تنزيل الأصوات',
                    accessibilityLabel: 'تنزيل كل الأصوات',
                    icon: 'download-multiple',
                    tone: 'info',
                    loading: saving,
                    disabled: !list.length,
                    onPress: () => void saveAudio(list),
                  },
                  { label: 'حذف الكل', icon: 'delete-sweep-outline', tone: 'danger', disabled: !list.length, onPress: removeAll },
                ]}
              />
            )}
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
            <Card accessibilityLabel={`تسجيل ${item.displayName}`} selected={selecting && isSelected}>
              <Pressable
                accessibilityRole={selecting ? 'checkbox' : 'button'}
                accessibilityState={selecting ? { checked: isSelected } : undefined}
                accessibilityLabel={selecting ? `تحديد ${item.displayName}` : `تفاصيل ${item.displayName}`}
                onPress={() => (selecting ? toggle(item.id) : setSheet({ kind: 'details', recording: item }))}
                style={{ gap: spacing.sm }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  {selecting ? <CheckMark checked={isSelected} /> : null}
                  <View style={{ flex: 1 }}>
                    <SectionHeader
                      title={item.displayName}
                      subtitle={formatDateTime(item.startedAt)}
                      icon={item.isRecord ? 'road-variant' : 'playlist-edit'}
                      tone={item.isRecord ? 'primary' : 'teal'}
                      trailing={<Badge text={status.label} tone={status.tone} />}
                    />
                  </View>
                </View>
                <MetricStrip
                  items={[
                    { label: 'لوحة', value: item.totalPlates },
                    { label: 'مطلوبة', value: item.matchedCount, tone: item.matchedCount ? 'danger' : 'neutral' },
                    { label: 'سليمة', value: item.unmatchedCount, tone: 'success' },
                  ]}
                />
                <InfoChips
                  items={[
                    { icon: 'playlist-edit', text: item.isRecord ? null : 'تشييك يدوي', tone: 'teal' },
                    { icon: 'timer-outline', text: item.durationSeconds !== null ? `المدة ${formatDuration(item.durationSeconds)}` : null },
                    { icon: 'map-marker-outline', text: `نقاط الموقع ${formatNumber(item.totalGpsPoints)}`, tone: 'teal' },
                  ]}
                />
              </Pressable>
              {!selecting ? (
                <ActionBar
                  actions={[
                    { label: 'اللوحات', icon: 'table-large', onPress: () => router.push({ pathname: '/recording-plates', params: { id: item.id, name: item.displayName } }) },
                    item.isRecord && { label: 'تشغيل', accessibilityLabel: 'تشغيل الصوت', icon: 'play-circle-outline', onPress: () => setSheet({ kind: 'play', recording: item }) },
                    {
                      label: 'Excel',
                      icon: 'microsoft-excel',
                      onPress: () =>
                        startExport(`تصدير «${item.displayName}»`, exportFileName(item.displayName, 'xlsx'), (target, signal) => exportRecording(api(), item.id, target, signal), MIME.xlsx),
                    },
                    item.isRecord && {
                      label: 'الصوت',
                      accessibilityLabel: 'تنزيل الصوت',
                      icon: 'download-outline',
                      tone: 'info',
                      onPress: () =>
                        startExport(`صوت «${item.displayName}»`, exportFileName(item.displayName, 'm4a'), (target, signal) => downloadRecordingAudio(api(), item.id, target, signal), MIME.m4a),
                    },
                    item.isRecord && {
                      label: 'إعادة',
                      accessibilityLabel: 'إعادة التفريغ',
                      icon: 'refresh',
                      tone: 'teal',
                      disabled: busy,
                      onPress: () => void run(() => retryRecording(api(), item.id), 'بدأت إعادة التفريغ.'),
                    },
                    { label: 'لملف بيانات', accessibilityLabel: 'إضافة لملف بيانات', icon: 'database-plus-outline', tone: 'info', onPress: () => setSheet({ kind: 'append', recording: item }) },
                    { label: 'تعديل', accessibilityLabel: 'تعديل الحي والشارع', icon: 'pencil-outline', tone: 'warning', disabled: busy, onPress: () => setSheet({ kind: 'edit', recording: item }) },
                    { label: 'حذف', icon: 'trash-can-outline', tone: 'danger', disabled: busy, onPress: () => remove(item) },
                  ]}
                />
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
  const { spacing } = useTheme();
  const [tab, setTab] = useState<Tab>('recordings');
  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: spacing.lg, paddingBottom: 0 }}>
        <Choices<Tab>
          role="tab"
          options={[
            ['recordings', 'التسجيلات', 'microphone-outline'],
            ['archive', 'تفريغ اللوحات المسجلة', 'table-large'],
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === 'recordings' ? <RecordingsList /> : <ArchiveTab />}
    </View>
  );
}
