// Source A, a referral file (contract 8.3): pick one (or take one opened from another app), the server
// reads its sheets, the user picks the sheets, each sheet's plate column, the referral columns to keep
// and the data columns to show, then the file is uploaded and the job starts.
import { File } from 'expo-file-system';
import { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { api } from '@/api';
import { toApiError, type ApiError } from '@/api/errors';
import { AppText, Banner, Button, Card, Chip, DropZone, ListHeading, ProgressBar, SelectRow, TextField } from '@/components/ui';
import { pickSpreadsheet, stageForUpload } from '@/features/files/pick';
import { formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { inspectReferralFile, uploadReferralJob } from './api';
import {
  HISTORICAL_COLUMNS,
  incomingFileName,
  referralColumnOptions,
  REFERRAL_EXTENSIONS,
  sheetDefaults,
  uploadJobFields,
  type FilterType,
  type HistoricalColumn,
  type SheetChoices,
  type SheetInfo,
} from './rules';
import { useIncomingFile } from './store';

export const PASSWORD_NEEDED = 'الملف محمي بكلمة مرور. أدخلها ثم اضغط «قراءة الملف».';
export const PASSWORD_WRONG = 'كلمة مرور الملف غير صحيحة.';

/** An encrypted file fails inside the server's Excel reader, which only says so in its error text. */
const isPasswordError = (error: ApiError) => error.serverErrors.some((e) => /password|encrypt/i.test(e));

const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

export function ReferralFileSection({
  filterType,
  onStarted,
  onTakeIncoming,
}: {
  filterType: FilterType;
  onStarted: (jobId: string) => void;
  /** The file source must stay selected once the incoming file is taken (it is shown only while one waits). */
  onTakeIncoming?: () => void;
}) {
  const { spacing } = useTheme();
  const incoming = useIncomingFile((s) => s.uri);
  const [file, setFile] = useState<{ uri: string; name: string } | null>(null);
  const [password, setPassword] = useState('');
  const [askPassword, setAskPassword] = useState(false);
  const [sheets, setSheets] = useState<SheetInfo[] | null>(null);
  const [choices, setChoices] = useState<SheetChoices>({ selected: [], plateColumn: {}, referralColumns: [] });
  const [historical, setHistorical] = useState<HistoricalColumn[]>(HISTORICAL_COLUMNS.map((c) => c.value));
  const [busy, setBusy] = useState<'reading' | 'uploading' | null>(null);
  const [progress, setProgress] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  const inspect = async (target: { uri: string; name: string }, pass: string) => {
    setBusy('reading');
    setProblem(null);
    setSheets(null);
    controller.current = new AbortController();
    try {
      const result = await inspectReferralFile(api(), target.uri, pass, { signal: controller.current.signal });
      if (!result.sheets.length) return setProblem('لا توجد أوراق فيها بيانات في هذا الملف.');
      setSheets(result.sheets);
      setChoices(sheetDefaults(result.sheets));
      setAskPassword(Boolean(pass.trim()));
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.kind === 'cancelled') return;
      if (isPasswordError(apiError)) {
        setAskPassword(true);
        setProblem(pass.trim() ? PASSWORD_WRONG : PASSWORD_NEEDED);
      } else {
        setProblem(apiError.message);
      }
    } finally {
      setBusy(null);
    }
  };

  const take = async (target: { uri: string; name: string }) => {
    setFile(target);
    setPassword('');
    setAskPassword(false);
    await inspect(target, '');
  };

  const pick = async () => {
    const picked = await pickSpreadsheet();
    if (!picked) return;
    const extension = picked.name.split('.').at(-1)?.toLowerCase() ?? '';
    if (!REFERRAL_EXTENSIONS.includes(extension)) return setProblem('اختر ملف Excel أو CSV.');
    await take({ uri: await stageForUpload(picked, picked.name), name: picked.name });
  };

  /** A file opened with the app: copied under a name with the right extension (the server checks it). */
  const takeIncoming = async (uri: string) => {
    onTakeIncoming?.();
    useIncomingFile.getState().clear();
    try {
      let name: string | null = null;
      let type: string | null = null;
      try {
        const source = new File(uri);
        name = source.name || null;
        type = source.type || null;
      } catch {
        // Unknown name: one is made from the type.
      }
      const fileName = incomingFileName(uri, name, type);
      await take({ uri: await stageForUpload({ uri, name: fileName, size: null }, fileName), name: fileName });
    } catch {
      setProblem('تعذّر فتح الملف الذي أُرسل إلى التطبيق.');
    }
  };

  const start = async () => {
    if (!file || !sheets) return;
    if (!choices.selected.length) return setProblem('اختر ورقة واحدة على الأقل.');
    setBusy('uploading');
    setProgress(0);
    setProblem(null);
    controller.current = new AbortController();
    try {
      const jobId = await uploadReferralJob(
        api(),
        file.uri,
        uploadJobFields({ ...choices, sheets, historicalColumns: historical, filterType, password }),
        { onProgress: (p) => setProgress(p.fraction), signal: controller.current.signal },
      );
      setFile(null);
      setSheets(null);
      onStarted(jobId);
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.kind !== 'cancelled') setProblem(apiError.message);
    } finally {
      setBusy(null);
    }
  };

  const options = sheets ? referralColumnOptions(sheets, choices) : [];

  return (
    <View style={{ gap: spacing.md }}>
      {incoming ? (
        <Banner
          tone="info"
          message="فُتح ملف إحالة من تطبيق آخر."
          // Not while another file is read or uploaded: both would write the same choices.
          action={busy === null ? { label: 'استخدام الملف', onPress: () => void takeIncoming(incoming) } : undefined}
          onDismiss={() => useIncomingFile.getState().clear()}
        />
      ) : null}
      <DropZone
        label={file ? `تغيير الملف (${file.name})` : 'اختيار ملف الإحالة'}
        hint="Excel أو CSV"
        icon={file ? 'file-excel' : 'cloud-upload'}
        onPress={() => void pick()}
        disabled={busy !== null}
      />

      {file && askPassword ? (
        <View style={{ gap: spacing.sm }}>
          <TextField label="كلمة مرور الملف" value={password} onChangeText={setPassword} secure icon="lock-outline" />
          <Button label="قراءة الملف" onPress={() => void inspect(file, password)} loading={busy === 'reading'} />
        </View>
      ) : null}
      {busy === 'reading' ? <AppText color="textMuted">جارٍ قراءة أوراق الملف…</AppText> : null}
      {problem ? <Banner tone="danger" message={problem} /> : null}

      {sheets ? (
        <>
          <ListHeading
            title="الأوراق"
            trailing={<Button label="كل الأوراق" size="sm" variant="ghost" onPress={() => setChoices((c) => ({ ...c, selected: sheets.map((s) => s.index) }))} />}
          />
          {sheets.map((s) => {
            const selected = choices.selected.includes(s.index);
            return (
              <Card key={s.index} accessibilityLabel={`ورقة ${s.name}`} style={{ padding: spacing.sm }}>
                <SelectRow
                  role="checkbox"
                  icon="table-large"
                  label={s.name}
                  subtitle={`${formatNumber(s.rowCount)} صف`}
                  accessibilityLabel={`${s.name} (${formatNumber(s.rowCount)} صف)`}
                  selected={selected}
                  onPress={() => setChoices((c) => ({ ...c, selected: toggle(c.selected, s.index) }))}
                />
                {selected ? (
                  <>
                    <AppText variant="label" color="textMuted">
                      عمود رقم اللوحة
                    </AppText>
                    <ScrollView horizontal contentContainerStyle={{ gap: spacing.xs }}>
                      {s.headers.map((h, i) => (
                        <Chip
                          key={i}
                          role="radio"
                          label={h?.trim() || `عمود ${i + 1}`}
                          selected={choices.plateColumn[s.index] === i}
                          onPress={() => setChoices((c) => ({ ...c, plateColumn: { ...c.plateColumn, [s.index]: i } }))}
                        />
                      ))}
                    </ScrollView>
                  </>
                ) : null}
              </Card>
            );
          })}

          {options.length ? (
            <>
              <ListHeading title="أعمدة من ملف الإحالة تظهر في النتيجة (اختياري)" />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                {options.map((o) => (
                  <Chip
                    key={o}
                    label={o}
                    selected={choices.referralColumns.includes(o)}
                    onPress={() => setChoices((c) => ({ ...c, referralColumns: toggle(c.referralColumns, o) }))}
                  />
                ))}
              </View>
            </>
          ) : null}

          <ListHeading title="أعمدة البيانات المعروضة مع كل لوحة مطابقة" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {HISTORICAL_COLUMNS.map((c) => (
              <Chip key={c.value} label={c.label} selected={historical.includes(c.value)} onPress={() => setHistorical((h) => toggle(h, c.value))} />
            ))}
          </View>

          {busy === 'uploading' ? (
            <ProgressBar label="جارٍ رفع ملف الإحالة…" fraction={progress} onCancel={() => controller.current?.abort()} />
          ) : null}
          <Button label="بدء الفرز" icon="filter-check-outline" onPress={() => void start()} loading={busy === 'uploading'} disabled={busy !== null} fullWidth />
        </>
      ) : null}
    </View>
  );
}
