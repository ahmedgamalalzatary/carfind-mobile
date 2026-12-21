// The sheets of a recording (contract 6), as in the first app: its details with every action under them, its
// district and street, and appending its plates to a data file.
import { useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { afterPopup, AppText, Banner, Button, DetailsBox, Divider, ErrorState, Field, Icon, LoadingState, SelectRow, Sheet, TextField, useToast, type IconName } from '@/components/ui';
import { useMyPermissions } from '@/features/auth/queries';
import { useExport } from '@/features/files/ExportSheet';
import { fileKeys, useDataFiles } from '@/features/files/queries';
import { dataFileAccess } from '@/features/files/rules';
import { exportFileName, MIME } from '@/lib/files';
import { formatDateTime, formatDuration, formatNumber, parseServerDate } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { useSession } from '@/stores/session';
import { toneColors, toneInk, useTheme, type Tone } from '@/theme';

import { appendRecordingToDataFile, completeRecording, exportRecording, updateRecordingPlace, type AppendMode } from './api';
import type { RecordingUploads } from './pending';
import { recordingKeys, refreshRecordings, useRecordingDetail } from './queries';
import { audioFileProblem, isProcessing, RECORDING_STATUS, type RecordingSummary } from './rules';

function Line({ label, value }: { label: string; value: string | null | undefined }) {
  return <Field label={label} value={value?.trim() ? value : '—'} />;
}

/** A number of the recording in its own tinted box. */
function Tile({ label, value, icon, tone }: { label: string; value: string; icon: IconName; tone: Exclude<Tone, 'neutral'> }) {
  const { colors, radius, spacing } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: `${strong}40`, backgroundColor: soft }}
    >
      <Icon name={icon} size={24} color={tone} />
      <View style={{ flex: 1 }}>
        <AppText variant="caption" color="textMuted" numberOfLines={1} adjustsFontSizeToFit>
          {label}
        </AppText>
        <AppText variant="title" weight="bold" style={{ color: strong }}>
          {value}
        </AppText>
      </View>
    </View>
  );
}

function TintButton({ label, icon, tone, disabled = false, loading = false, onPress }: { label: string; icon: IconName; tone: Exclude<Tone, 'neutral'>; disabled?: boolean; loading?: boolean; onPress: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={() => {
        tick.selection();
        onPress();
      }}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.xs + 2,
        minHeight: 46,
        paddingHorizontal: spacing.xs,
        borderRadius: radius.md,
        borderWidth: 1.2,
        borderColor: `${strong}55`,
        backgroundColor: soft,
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      })}
    >
      {loading ? <ActivityIndicator size="small" color={strong} /> : <Icon name={icon} size={18} color={tone} />}
      <AppText variant="label" weight="bold" numberOfLines={1} adjustsFontSizeToFit style={{ color: toneInk(colors, tone), flexShrink: 1 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

type DetailsProps = {
  recording: RecordingSummary;
  uploads: RecordingUploads;
  onClose: () => void;
  onEdit: () => void;
  onAppend: () => void;
  onDelete: () => void;
};

export function DetailsSheet({ recording, uploads, onClose, onEdit, onAppend, onDelete }: DetailsProps) {
  const { colors, radius, spacing } = useTheme();
  const startExport = useExport();
  const detail = useRecordingDetail(recording.id);
  const d = detail.data;
  const status = RECORDING_STATUS[recording.status];
  const busy = isProcessing(recording.status);
  const tone = status.group === 'completed' ? 'primary' : status.group === 'failed' ? 'danger' : 'warning';
  const started = parseServerDate(d?.startedAt);
  const ended = parseServerDate(d?.endedAt);
  const seconds = recording.durationSeconds ?? (started && ended ? (ended.getTime() - started.getTime()) / 1000 : null);

  /** One popup at a time: this one leaves first. */
  const then = (action: () => void) => () => {
    onClose();
    afterPopup(action);
  };
  const excel = (share?: 'share') =>
    then(() =>
      startExport(`Excel «${recording.displayName}»`, exportFileName(recording.displayName, 'xlsx'), (target, signal) => exportRecording(api(), recording.id, target, signal), MIME.xlsx, share),
    );

  return (
    <Sheet
      visible
      title={recording.displayName}
      subtitle={status.label}
      icon={status.group === 'completed' ? 'check-circle' : status.group === 'failed' ? 'alert-circle-outline' : 'timer-sand'}
      iconTone={tone}
      onClose={onClose}
    >
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Tile label="إجمالي اللوحات" value={formatNumber(recording.totalPlates)} icon="numeric" tone="primary" />
          <Tile label="المطلوبة" value={formatNumber(recording.matchedCount)} icon="check-decagram" tone="primary" />
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Tile label="مدة التسجيل" value={seconds !== null ? formatDuration(seconds) : '—'} icon="microphone-outline" tone="info" />
          <Tile label="نقاط الموقع" value={formatNumber(recording.totalGpsPoints)} icon="map-marker" tone="warning" />
        </View>
      </View>
      {detail.isPending ? (
        <LoadingState />
      ) : detail.isError ? (
        <ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} />
      ) : d ? (
        <>
          {d.status === 'Failed' && d.processingError ? <Banner tone="danger" message={`سبب الفشل: ${d.processingError}`} /> : null}
          <DetailsBox>
            <Line label="النوع" value={d.isRecord ? 'تسجيل صوتي' : 'تشييك يدوي'} />
            <Divider />
            <Line label="المسجل" value={d.recorderName} />
            <Divider />
            <Line label="الحي" value={d.district} />
            <Divider />
            <Line label="الشارع" value={d.street} />
            <Divider />
            <Line label="ورقة Excel" value={d.excelSheetName} />
            <Divider />
            <Line label="تتبع الموقع" value={d.trackingMode === 'Auto' ? `تلقائي (كل ${d.trackingIntervalSeconds} ث)` : 'يدوي'} />
            <Divider />
            <Line label="البداية" value={formatDateTime(d.startedAt)} />
            <Divider />
            <Line label="النهاية" value={d.endedAt ? formatDateTime(d.endedAt) : null} />
          </DetailsBox>
        </>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="عرض اللوحات"
        onPress={then(() => router.push({ pathname: '/recording-plates', params: { id: recording.id, name: recording.displayName } }))}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          minHeight: 52,
          paddingHorizontal: spacing.md,
          borderRadius: radius.md,
          backgroundColor: pressed ? colors.primaryPressed : colors.primary,
        })}
      >
        <Icon name="table-large" color="textOnPrimary" />
        <AppText weight="bold" color="textOnPrimary" style={{ flex: 1 }}>
          عرض اللوحات المرصودة
        </AppText>
        <AppText variant="label" weight="bold" color="textOnPrimary">{`${formatNumber(recording.totalPlates)} لوحة`}</AppText>
        <Icon name="chevron-left" color="textOnPrimary" />
      </Pressable>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <TintButton label="تنزيل Excel" icon="download-outline" tone="primary" onPress={excel()} />
        <TintButton label="مشاركة Excel" icon="share-variant" tone="teal" onPress={excel('share')} />
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <TintButton label="تعديل الشارع والحي" icon="map-marker-outline" tone="warning" disabled={busy} onPress={then(onEdit)} />
        <TintButton label="إلحاق بملف بيانات" icon="layers-plus" tone="violet" onPress={then(onAppend)} />
      </View>
      {recording.isRecord && status.group === 'pending' && !busy ? <FinishButton recording={recording} uploads={uploads} onDone={onClose} /> : null}
      <Button label="حذف جلسة التسجيل" icon="trash-can-outline" variant="dangerOutline" disabled={busy} onPress={then(onDelete)} fullWidth />
    </Sheet>
  );
}

/** A recording whose audio never reached the server: finish it with a file from the phone. */
function FinishButton({ recording, uploads, onDone }: { recording: RecordingSummary; uploads: RecordingUploads; onDone: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const finish = async () => {
    setProblem(null);
    const result = await DocumentPicker.getDocumentAsync({ type: ['audio/*'], copyToCacheDirectory: true, multiple: false });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    const issue = audioFileProblem(asset.name, asset.size ?? null);
    if (issue) return setProblem(issue);
    setBusy(true);
    try {
      await completeRecording(api(), recording.id, asset.uri);
      toast.show('رُفع الصوت وبدأ التفريغ في الخلفية.', 'success');
      void uploads.watch(recording.id, recording.displayName);
      void refreshRecordings(queryClient);
      onDone();
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <Button label="إنهاء الجلسة بملف صوتي" icon="file-music-outline" onPress={() => void finish()} loading={busy} fullWidth />
    </>
  );
}

export function EditPlaceSheet({ recording, onClose }: { recording: RecordingSummary; onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const detail = useRecordingDetail(recording.id);
  return (
    <Sheet visible title="تعديل الشارع والحي" subtitle={recording.displayName} icon="map-marker-outline" iconTone="warning" onClose={onClose}>
      {detail.isPending ? (
        <LoadingState />
      ) : detail.isError ? (
        <ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} />
      ) : (
        <EditPlaceForm
          key={detail.data.id}
          district={detail.data.district}
          street={detail.data.street}
          onClose={onClose}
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

function EditPlaceForm(props: { district: string; street: string; onClose: () => void; onSave: (place: { district: string; street: string }) => Promise<void> }) {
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
      <TextField label="الشارع" icon="road-variant" value={street} onChangeText={setStreet} maxLength={150} />
      <TextField label="الحي" icon="city" value={district} onChangeText={setDistrict} maxLength={150} />
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="إلغاء" variant="quiet" disabled={busy} onPress={props.onClose} style={{ flex: 2 }} />
        <Button label="حفظ التعديل" icon="content-save-outline" onPress={() => void save()} loading={busy} style={{ flex: 3 }} />
      </View>
    </View>
  );
}

const MODES: { value: AppendMode; label: string; about: string; icon: IconName }[] = [
  { value: 'All', label: 'الكل', about: 'جميع اللوحات', icon: 'layers' },
  { value: 'MatchedOnly', label: 'المطلوبة فقط', about: 'في ملف التشييك', icon: 'check-decagram' },
  { value: 'UnmatchedOnly', label: 'السليمة فقط', about: 'غير مطلوبة', icon: 'check-circle-outline' },
];

export function AppendSheet({ recording, onClose }: { recording: RecordingSummary; onClose: () => void }) {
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
    <Sheet visible title="إلحاق اللوحات بملف بيانات" subtitle={recording.displayName} icon="layers-plus" iconTone="violet" onClose={onClose}>
      <AppText variant="label" weight="bold">
        ملف البيانات المستهدف
      </AppText>
      {files.isPending ? (
        <LoadingState />
      ) : targets.length ? (
        <View accessibilityRole="radiogroup" style={{ gap: spacing.sm }}>
          {targets.map((f) => (
            <SelectRow
              key={f.id}
              label={f.fileName}
              subtitle={`${formatNumber(f.rowCount)} لوحة`}
              accessibilityLabel={`${f.fileName} (${formatNumber(f.rowCount)})`}
              icon="table-large"
              selected={fileId === f.id}
              onPress={() => setFileId(f.id)}
            />
          ))}
        </View>
      ) : (
        <AppText color="textMuted">لا توجد ملفات بيانات يمكنك الإضافة إليها.</AppText>
      )}
      <AppText variant="label" weight="bold">
        اللوحات التي تُلحق
      </AppText>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: spacing.sm }}>
        {MODES.map((m) => {
          const on = m.value === mode;
          return (
            <Pressable
              key={m.value}
              accessibilityRole="radio"
              accessibilityLabel={m.label}
              accessibilityState={{ checked: on }}
              onPress={() => {
                tick.selection();
                setMode(m.value);
              }}
              style={{
                flex: 1,
                alignItems: 'center',
                gap: spacing.xxs,
                paddingVertical: spacing.md,
                paddingHorizontal: spacing.xs,
                borderRadius: radius.md,
                borderWidth: on ? 2 : 1,
                borderColor: on ? colors.primary : colors.border,
                backgroundColor: on ? colors.primarySoft : colors.inset,
              }}
            >
              <Icon name={m.icon} size={22} color={on ? 'primary' : 'textSubtle'} />
              <AppText variant="label" weight="bold" align="center" color={on ? 'text' : 'textMuted'} numberOfLines={1} adjustsFontSizeToFit>
                {m.label}
              </AppText>
              <AppText variant="caption" align="center" color={on ? 'primary' : 'textSubtle'} numberOfLines={1} adjustsFontSizeToFit>
                {m.about}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <Button label="تأكيد الإلحاق" icon="check-circle" onPress={() => void submit()} loading={busy} disabled={!targets.length} fullWidth />
    </Sheet>
  );
}
