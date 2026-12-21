// The recordings on the server (contract 6), in the lower half of the recording page: search, status filters
// with counts, and a card each with its player and actions. Selecting several deletes them or saves their
// audio. Plates typed in have no audio and are not listed here: they are in the archive.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Badge, Button, Card, CheckMark, FilterChips, Icon, SearchBox, useConfirm, useToast, type IconName } from '@/components/ui';
import { useExport } from '@/features/files/ExportSheet';
import { downloadTarget } from '@/features/files/pick';
import { exportFileName, MIME, saveFilesToDevice } from '@/lib/files';
import { formatDateTime, formatDuration, formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useTheme, type Tone } from '@/theme';

import { deleteAllRecordings, deleteRecording, downloadRecordingAudio, retryRecording } from './api';
import { RecordingAudio } from './AudioBar';
import { refreshRecordings, useRecordings } from './queries';
import { countRecordings, filterRecordings, isProcessing, RECORDING_STATUS, type RecordingFilter, type RecordingSummary } from './rules';
import { useRecorderStore } from './store';

const FILTERS: { value: RecordingFilter; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'completed', label: 'مكتملة' },
  { value: 'pending', label: 'قيد الانتظار' },
  { value: 'failed', label: 'فشل' },
];

export type RecordingSheet = { kind: 'details' | 'edit' | 'append'; recording: RecordingSummary };

/** Everything the list needs, held by the page so the cards can be rows of its one scrolling list. */
export function useVoiceRecordings() {
  const toast = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const query = useRecordings();
  // The field recorder needs the microphone: nothing plays while it works.
  const micFree = useRecorderStore((s) => s.status === 'idle');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RecordingFilter>('all');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const all = (query.data ?? []).filter((r) => r.isRecord);
  const shown = filterRecordings(all, search, filter);
  // What is ticked and still listed.
  const chosen = shown.filter((r) => selected.includes(r.id));
  const refresh = () => void refreshRecordings(queryClient);

  const stopSelecting = () => {
    tick.selection();
    setSelecting(false);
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

  const remove = async (r: RecordingSummary) => {
    const yes = await confirm({
      title: 'حذف جلسة التسجيل',
      itemName: r.displayName,
      message: 'يُحذف التسجيل وصوته ولوحاته نهائياً. ما فُرّغ منه يبقى في الأرشيف.',
      destructive: true,
    });
    if (yes) await run(() => deleteRecording(api(), r.id), 'تم حذف التسجيل.');
  };

  const retry = async (r: RecordingSummary) => {
    const yes = await confirm({
      title: 'إعادة تفريغ التسجيل',
      message: `تُستخرج لوحات «${r.displayName}» من الصوت من جديد وتُفحص مرة أخرى.`,
      confirmLabel: 'إعادة التفريغ',
      icon: 'refresh',
      confirmIcon: 'refresh',
    });
    if (yes) await run(() => retryRecording(api(), r.id), 'بدأت إعادة التفريغ.');
  };

  const removeChosen = async () => {
    const yes = await confirm({
      title: 'مسح التسجيلات المحددة',
      itemName: `${formatNumber(chosen.length)} تسجيل محدد`,
      message: 'تُحذف التسجيلات المحددة وأصواتها ولوحاتها نهائياً. ما زال قيد التفريغ لا يُحذف.',
      confirmLabel: 'تأكيد المسح',
      destructive: true,
    });
    if (!yes) return;
    let deleted = 0;
    for (const r of chosen) {
      if (isProcessing(r.status)) continue;
      try {
        await deleteRecording(api(), r.id);
        deleted += 1;
      } catch {
        // Counted below as not deleted.
      }
    }
    const every = deleted === chosen.length;
    toast.show(every ? `تم حذف ${formatNumber(deleted)} تسجيل.` : `حُذف ${formatNumber(deleted)} من ${formatNumber(chosen.length)}.`, every ? 'success' : 'info');
    setSelecting(false);
    setSelected([]);
    refresh();
  };

  const removeAll = async () => {
    const yes = await confirm({
      title: 'مسح جميع التسجيلات',
      itemName: 'كافة جلسات التسجيل',
      message: 'تُحذف كل تسجيلاتك وأصواتها ولوحاتها نهائياً. الأرشيف نفسه يبقى.',
      confirmLabel: 'تأكيد المسح',
      icon: 'delete-sweep',
      destructive: true,
    });
    if (!yes) return;
    try {
      const count = await deleteAllRecordings(api());
      toast.show(count ? `تم حذف ${formatNumber(count)} تسجيل.` : 'لا توجد تسجيلات للحذف.', 'success');
      refresh();
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    }
  };

  /** Downloads the audio of the chosen recordings (or all), then saves them together. */
  const saveAudio = async () => {
    setSaving(true);
    try {
      const files = [];
      for (const r of selecting ? chosen : all) {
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

  return {
    query,
    all,
    shown,
    chosen,
    counts: countRecordings(all),
    search: { set: setSearch },
    filter,
    setFilter,
    selecting,
    startSelecting: (first?: string) => {
      setSelecting(true);
      setSelected(first ? [first] : []);
    },
    stopSelecting,
    toggle: (id: string) => {
      tick.selection();
      setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    },
    toggleAll: () => {
      tick.selection();
      setSelected(chosen.length === shown.length ? [] : shown.map((r) => r.id));
    },
    saving,
    saveAudio,
    remove,
    removeChosen,
    removeAll,
    retry,
    playingId: micFree ? playingId : null,
    play: setPlayingId,
  };
}

export type VoiceRecordings = ReturnType<typeof useVoiceRecordings>;

/** Over the cards: search, filters, selecting, and what to do with the selected ones or all. */
export function VoiceTools({ voice }: { voice: VoiceRecordings }) {
  const { spacing } = useTheme();
  const { all, shown, chosen, selecting } = voice;
  const everyOne = shown.length > 0 && chosen.length === shown.length;
  return (
    <View style={{ gap: spacing.md }}>
      <SearchBox onSearch={voice.search.set} placeholder="بحث باسم التسجيل" />
      <FilterChips options={FILTERS.map((x) => ({ ...x, count: voice.counts[x.value] }))} value={voice.filter} onChange={voice.setFilter} />
      {all.length ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selecting && everyOne }}
              accessibilityLabel={selecting ? 'تحديد الكل' : 'تحديد متعدد'}
              hitSlop={8}
              onPress={() => (selecting ? voice.toggleAll() : voice.startSelecting())}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
            >
              <CheckMark checked={selecting && everyOne} />
              <AppText variant="label" weight={selecting ? 'bold' : 'regular'} color="textMuted">
                {selecting ? `تحديد الكل (${formatNumber(chosen.length)}/${formatNumber(shown.length)})` : 'تحديد متعدد'}
              </AppText>
            </Pressable>
            {selecting ? <Button label="إلغاء التحديد" size="sm" variant="ghost" onPress={voice.stopSelecting} /> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button
              label={selecting ? `مسح المحددة (${formatNumber(chosen.length)})` : 'مسح الكل'}
              accessibilityLabel={selecting ? 'مسح التسجيلات المحددة' : 'مسح كل التسجيلات'}
              icon="delete-sweep"
              size="sm"
              variant="dangerOutline"
              disabled={selecting && !chosen.length}
              onPress={() => void (selecting ? voice.removeChosen() : voice.removeAll())}
              style={{ flex: 1 }}
            />
            <Button
              label={selecting ? `تنزيل المحددة (${formatNumber(chosen.length)})` : 'تنزيل الكل'}
              accessibilityLabel={selecting ? 'تنزيل أصوات المحددة' : 'تنزيل كل الأصوات'}
              icon="download-multiple"
              size="sm"
              loading={voice.saving}
              disabled={selecting && !chosen.length}
              onPress={() => void voice.saveAudio()}
              style={{ flex: 1 }}
            />
          </View>
        </>
      ) : null}
    </View>
  );
}

const Fact = ({ icon, text }: { icon: IconName; text: string }) => {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xxs }}>
      <Icon name={icon} size={15} color="textSubtle" />
      <AppText variant="caption" color="textMuted">
        {text}
      </AppText>
    </View>
  );
};

export function RecordingCard({ recording: r, voice, onSheet }: { recording: RecordingSummary; voice: VoiceRecordings; onSheet: (sheet: RecordingSheet) => void }) {
  const { colors, spacing } = useTheme();
  const startExport = useExport();
  const status = RECORDING_STATUS[r.status];
  const busy = isProcessing(r.status);
  const failed = status.group === 'failed';
  const { selecting } = voice;
  const checked = selecting && voice.chosen.some((c) => c.id === r.id);
  const audio = (then?: 'share') =>
    startExport(`صوت «${r.displayName}»`, exportFileName(r.displayName, 'm4a'), (target, signal) => downloadRecordingAudio(api(), r.id, target, signal), MIME.m4a, then);

  return (
    <Card accessibilityLabel={`تسجيل ${r.displayName}`} selected={checked}>
      <Pressable
        accessibilityRole={selecting ? 'checkbox' : 'button'}
        accessibilityState={selecting ? { checked } : undefined}
        accessibilityLabel={selecting ? `تحديد ${r.displayName}` : `تفاصيل ${r.displayName}`}
        onPress={() => (selecting ? voice.toggle(r.id) : onSheet({ kind: 'details', recording: r }))}
        onLongPress={() => {
          if (selecting) return;
          tick.heavy();
          voice.startSelecting(r.id);
        }}
        style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}
      >
        {selecting ? <CheckMark checked={checked} /> : null}
        <View style={{ flex: 1, gap: spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Icon name="road-variant" color="primary" />
            <AppText weight="bold" numberOfLines={2} style={{ flex: 1 }}>
              {r.displayName}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md }}>
            {r.durationSeconds !== null ? <Fact icon="microphone-outline" text={`المدة ${formatDuration(r.durationSeconds)}`} /> : null}
            <Fact icon="map-marker-outline" text={`${formatNumber(r.totalGpsPoints)} نقطة`} />
            <Fact icon="clock-outline" text={formatDateTime(r.startedAt)} />
          </View>
          {r.totalPlates ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              <Badge text={`${formatNumber(r.matchedCount)} مطلوبة`} tone={r.matchedCount ? 'primary' : 'default'} />
              <Badge text={`${formatNumber(r.unmatchedCount)} سليمة`} />
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          {busy ? <ActivityIndicator size="small" color={colors.warning} /> : null}
          <Badge text={status.group === 'completed' && r.totalPlates ? `${status.label} • ${formatNumber(r.totalPlates)}` : status.label} tone={status.group === 'completed' ? 'primary' : status.group === 'failed' ? 'danger' : 'warning'} />
        </View>
      </Pressable>
      {selecting ? null : (
        <>
          <RecordingAudio
            id={r.id}
            name={r.displayName}
            seconds={r.durationSeconds}
            active={voice.playingId === r.id}
            onPlay={() => voice.play(r.id)}
            onFail={() => voice.play(null)}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <CardIcon icon="information-outline" label="التفاصيل" onPress={() => onSheet({ kind: 'details', recording: r })} />
            <CardIcon icon="refresh" label="إعادة التفريغ" tone={failed ? 'danger' : 'primary'} boxed disabled={busy} onPress={() => void voice.retry(r)} />
            <CardIcon icon="download-outline" label="تنزيل الصوت" tone="primary" onPress={() => audio()} />
            <CardIcon icon="share-variant" label="مشاركة الصوت" onPress={() => audio('share')} />
            <CardIcon icon="playlist-edit" label="تعديل الحي والشارع" tone="warning" disabled={busy} onPress={() => onSheet({ kind: 'edit', recording: r })} />
            <CardIcon icon="trash-can-outline" label="حذف" tone="danger" disabled={busy} onPress={() => void voice.remove(r)} />
          </View>
        </>
      )}
    </Card>
  );
}

function CardIcon({ icon, label, tone = 'neutral', boxed = false, disabled = false, onPress }: { icon: IconName; label: string; tone?: Exclude<Tone, 'neutral'> | 'neutral'; boxed?: boolean; disabled?: boolean; onPress: () => void }) {
  const { colors, radius } = useTheme();
  const color = tone === 'neutral' ? 'text' : tone;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        tick.selection();
        onPress();
      }}
      style={({ pressed }) => ({
        width: 44,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.sm,
        borderWidth: boxed ? 1.2 : 0,
        borderColor: `${colors[color]}66`,
        backgroundColor: pressed ? colors.surfaceRaised : 'transparent',
        opacity: disabled ? 0.35 : 1,
      })}
    >
      <Icon name={icon} size={21} color={color} />
    </Pressable>
  );
}
