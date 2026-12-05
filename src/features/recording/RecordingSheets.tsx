// The sheets of the recordings list (contract 6): details, edit district/street, append to a data
// file, and play the audio.
import { useQueryClient } from '@tanstack/react-query';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Button, Card, ErrorState, LoadingState, Sheet, TextField, useToast } from '@/components/ui';
import { useMyPermissions } from '@/features/auth/queries';
import { downloadTarget } from '@/features/files/pick';
import { fileKeys, useDataFiles } from '@/features/files/queries';
import { dataFileAccess } from '@/features/files/rules';
import { formatDateTime, formatDuration, formatNumber, parseServerDate } from '@/lib/format';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { appendRecordingToDataFile, downloadRecordingAudio, updateRecordingPlace, type AppendMode } from './api';
import { recordingKeys, refreshRecordings, useRecordingDetail } from './queries';
import { RECORDING_STATUS, type RecordingSummary } from './rules';

function Line({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
      <AppText color="textMuted">{label}</AppText>
      <AppText style={{ flexShrink: 1 }}>{value?.toString().trim() ? value : '—'}</AppText>
    </View>
  );
}

export function DetailsSheet({ recording, onClose }: { recording: RecordingSummary | null; onClose: () => void }) {
  const { spacing } = useTheme();
  const detail = useRecordingDetail(recording?.id ?? null);
  if (!recording) return null;
  const d = detail.data;
  const started = parseServerDate(d?.startedAt);
  const ended = parseServerDate(d?.endedAt);
  const seconds = started && ended ? (ended.getTime() - started.getTime()) / 1000 : null;
  return (
    <Sheet visible title={`تفاصيل «${recording.displayName}»`} onClose={onClose}>
      {detail.isPending ? (
        <LoadingState />
      ) : detail.isError ? (
        <ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} />
      ) : d ? (
        <View style={{ gap: spacing.xs }}>
          <Line label="النوع" value={d.isRecord ? 'تسجيل صوتي' : 'تشييك يدوي'} />
          <Line label="الحالة" value={RECORDING_STATUS[d.status].label} />
          <Line label="المسجل" value={d.recorderName} />
          <Line label="الحي" value={d.district} />
          <Line label="الشارع" value={d.street} />
          <Line label="ورقة Excel" value={d.excelSheetName} />
          <Line label="تتبع الموقع" value={d.trackingMode === 'Auto' ? `تلقائي (كل ${d.trackingIntervalSeconds} ث)` : 'يدوي'} />
          <Line label="البداية" value={formatDateTime(d.startedAt)} />
          <Line label="النهاية" value={d.endedAt ? formatDateTime(d.endedAt) : null} />
          <Line label="المدة" value={seconds !== null ? formatDuration(seconds) : null} />
          <Line label="عدد اللوحات" value={formatNumber(d.totalPlates)} />
          <Line label="اللوحات المطلوبة" value={formatNumber(recording.matchedCount)} />
          <Line label="نقاط الموقع" value={formatNumber(d.totalGpsPoints)} />
          {d.status === 'Failed' && d.processingError ? (
            <Card tone="danger">
              <AppText>{`سبب الفشل: ${d.processingError}`}</AppText>
            </Card>
          ) : null}
        </View>
      ) : null}
    </Sheet>
  );
}

export function EditPlaceSheet({ recording, onClose }: { recording: RecordingSummary | null; onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const detail = useRecordingDetail(recording?.id ?? null);
  if (!recording) return null;
  return (
    <Sheet visible title="تعديل الحي والشارع" onClose={onClose}>
      {detail.isPending ? (
        <LoadingState />
      ) : detail.isError ? (
        <ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} />
      ) : (
        <EditPlaceForm
          key={detail.data.id}
          district={detail.data.district}
          street={detail.data.street}
          onSave={async (place) => {
            await updateRecordingPlace(api(), recording.id, place);
            toast.show('تم حفظ الحي والشارع. أعد التفريغ ليظهر الشارع الجديد في الأرشيف.', 'success');
            void queryClient.invalidateQueries({ queryKey: recordingKeys.detail(recording.id) });
            void refreshRecordings(queryClient);
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}

function EditPlaceForm(props: { district: string; street: string; onSave: (place: { district: string; street: string }) => Promise<void> }) {
  const { spacing } = useTheme();
  const [district, setDistrict] = useState(props.district);
  const [street, setStreet] = useState(props.street);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!district.trim() || !street.trim()) return setProblem('الحي والشارع مطلوبان.');
    setBusy(true);
    setProblem(null);
    try {
      await props.onSave({ district, street });
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <TextField label="الحي" value={district} onChangeText={setDistrict} maxLength={150} />
      <TextField label="الشارع" value={street} onChangeText={setStreet} maxLength={150} />
      {problem ? (
        <Card tone="danger" accessibilityRole="alert">
          <AppText>{problem}</AppText>
        </Card>
      ) : null}
      <Button label="حفظ" onPress={() => void save()} loading={busy} fullWidth />
    </View>
  );
}

const MODES: { value: AppendMode; label: string }[] = [
  { value: 'All', label: 'كل اللوحات' },
  { value: 'MatchedOnly', label: 'المطلوبة فقط' },
  { value: 'UnmatchedOnly', label: 'السليمة فقط' },
];

export function AppendSheet({ recording, onClose }: { recording: RecordingSummary | null; onClose: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const user = useSession((s) => s.session?.user);
  const permissions = useMyPermissions();
  const files = useDataFiles();
  const [mode, setMode] = useState<AppendMode>('All');
  const [fileId, setFileId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!recording) return null;

  const targets = (files.data?.items ?? []).filter(
    (f) => f.importStatus === 'Completed' && user && dataFileAccess(f, user, permissions.data).canManage,
  );

  const submit = async () => {
    if (!fileId) return setProblem('اختر ملف البيانات.');
    setBusy(true);
    setProblem(null);
    try {
      const result = await appendRecordingToDataFile(api(), recording.id, fileId, mode);
      toast.show(
        result.appendedCount ? `أُضيفت ${formatNumber(result.appendedCount)} لوحة إلى ملف البيانات.` : 'لا توجد لوحات بهذا الشرط.',
        result.appendedCount ? 'success' : 'info',
      );
      void queryClient.invalidateQueries({ queryKey: fileKeys.dataFiles });
      onClose();
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible title="إضافة اللوحات إلى ملف بيانات" onClose={onClose}>
      <View style={{ gap: spacing.md }}>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: spacing.sm }}>
          {MODES.map((m) => (
            <Pressable
              key={m.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: mode === m.value }}
              onPress={() => setMode(m.value)}
              style={{
                flex: 1,
                alignItems: 'center',
                padding: spacing.sm,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: mode === m.value ? colors.primary : colors.border,
                backgroundColor: mode === m.value ? colors.primarySoft : colors.surface,
              }}
            >
              <AppText variant="label" color={mode === m.value ? 'primary' : 'textMuted'}>
                {m.label}
              </AppText>
            </Pressable>
          ))}
        </View>
        {files.isPending ? (
          <LoadingState />
        ) : targets.length ? (
          <View style={{ gap: spacing.xs }}>
            {targets.map((f) => (
              <Button
                key={f.id}
                label={`${f.fileName} (${formatNumber(f.rowCount)})`}
                variant={fileId === f.id ? 'primary' : 'secondary'}
                size="sm"
                onPress={() => setFileId(f.id)}
              />
            ))}
          </View>
        ) : (
          <AppText color="textMuted">لا توجد ملفات بيانات يمكنك الإضافة إليها.</AppText>
        )}
        {problem ? (
          <Card tone="danger" accessibilityRole="alert">
            <AppText>{problem}</AppText>
          </Card>
        ) : null}
        <Button label="إضافة" onPress={() => void submit()} loading={busy} fullWidth />
      </View>
    </Sheet>
  );
}

/** Downloads the audio once, then plays it. Mount it per recording (key), so each starts fresh. */
export function PlayerSheet({ recording, onClose }: { recording: RecordingSummary; onClose: () => void }) {
  const { colors, spacing } = useTheme();
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    downloadRecordingAudio(api(), recording.id, downloadTarget(`${recording.displayName}.m4a`), controller.signal).then(
      (file) => setUri(file),
      (e: unknown) => {
        const apiError = toApiError(e);
        if (apiError.kind !== 'cancelled') setError(apiError.message);
      },
    );
    return () => controller.abort();
  }, [recording]);

  return (
    <Sheet visible title={`صوت «${recording.displayName}»`} onClose={onClose}>
      {error ? (
        <Card tone="danger" accessibilityRole="alert">
          <AppText>{error}</AppText>
        </Card>
      ) : uri ? (
        <Player uri={uri} />
      ) : (
        <View style={{ alignItems: 'center', gap: spacing.md }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText>جارٍ تنزيل الصوت…</AppText>
        </View>
      )}
    </Sheet>
  );
}

function Player({ uri }: { uri: string }) {
  const { spacing } = useTheme();
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const ended = status.duration > 0 && status.currentTime >= status.duration - 0.25;
  return (
    <View style={{ gap: spacing.md, alignItems: 'center' }}>
      <AppText variant="headline" weight="bold">{`${formatDuration(status.currentTime)} / ${formatDuration(status.duration)}`}</AppText>
      <Button
        label={status.playing ? 'إيقاف مؤقت' : 'تشغيل'}
        onPress={() => {
          if (status.playing) player.pause();
          else {
            if (ended) void player.seekTo(0);
            player.play();
          }
        }}
        fullWidth
      />
    </View>
  );
}
