// The popups of a sort result (contract 8.4): the table's columns, the menu of a row, the historical-record
// edit, the reports to download or share, and appending the job's plates to the active check file.
import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { ActionMenu, AppText, Badge, Banner, Button, Chip, Sheet, TextField, useConfirm, useToast, type IconName } from '@/components/ui';
import { useExport } from '@/features/files/ExportSheet';
import { fileKeys, useBanks, useCheckFiles } from '@/features/files/queries';
import { activeCheckFile } from '@/features/files/rules';
import { exportFileName, MIME } from '@/lib/files';
import { formatNumber } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import {
  appendJobToCheckFile,
  exportReport,
  recordEditFrom,
  removeMatch,
  updateRecord,
  whatsAppLink,
  type PickedRow,
  type RecordEdit,
  type ReportKind,
  type ResultColumn,
  type ResultRow,
} from './results';
import type { ReferralJob } from './rules';

const Problem = ({ text }: { text: string | null }) => (text ? <Banner tone="danger" message={text} /> : null);

export function ColumnsSheet({
  visible,
  columns,
  hidden,
  onChange,
  onClose,
}: {
  visible: boolean;
  columns: ResultColumn[];
  hidden: string[];
  onChange: (hidden: string[]) => void;
  onClose: () => void;
}) {
  const { spacing } = useTheme();
  const part = (title: string, kind: ResultColumn['kind'], tone: 'success' | 'teal') => {
    const list = columns.filter((c) => c.kind === kind);
    if (!list.length) return null;
    return (
      <View style={{ gap: spacing.sm }}>
        <AppText variant="label" weight="bold" color="textMuted">
          {title}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {list.map((c) => {
            const on = !hidden.includes(c.key);
            return (
              <Chip
                key={c.key}
                label={c.label}
                accessibilityLabel={`عمود ${c.label}`}
                tone={tone}
                selected={on}
                onPress={() => onChange(on ? [...hidden, c.key] : hidden.filter((k) => k !== c.key))}
              />
            );
          })}
        </View>
      </View>
    );
  };
  return (
    <Sheet visible={visible} title="أعمدة الجدول" subtitle="اضغط على العمود لإخفائه أو إظهاره في الجدول." icon="tune-variant" onClose={onClose}>
      {part('أعمدة ملف البيانات', 'data', 'success')}
      {part('أعمدة ملف الإحالة', 'referral', 'teal')}
      {hidden.length ? <Button label="إظهار الكل" variant="ghost" onPress={() => onChange([])} fullWidth /> : null}
      <Button label="تم" onPress={onClose} fullWidth />
    </Sheet>
  );
}

export function RowMenu({
  jobId,
  row,
  canEdit,
  onClose,
  onEdit,
  onChanged,
}: {
  jobId: string;
  row: PickedRow | null;
  canEdit: boolean;
  onClose: () => void;
  onEdit: (row: ResultRow) => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  if (!row) return null;
  const plate = formatPlate(row.normalizedPlate);

  const remove = async (fromDataFile: boolean) => {
    const yes = await confirm(
      fromDataFile
        ? {
            title: 'حذف الصف نهائياً من الداتا؟',
            itemName: `${plate} • ${row.dataFileName}`,
            message: 'يُحذف السجل من ملف البيانات ومن كل نتائج الفرز، ولن يظهر في أي فرز قادم. لا يمكن التراجع.',
            confirmLabel: 'حذف نهائي',
            destructive: true,
          }
        : { title: 'مسح من نتيجة الفرز؟', message: `تُزال ${plate} من نتيجة هذا الفرز فقط، ويبقى السجل في ملف البيانات.`, confirmLabel: 'مسح', icon: 'content-cut' },
    );
    if (!yes) return;
    try {
      await removeMatch(api(), jobId, row.matchResultId, fromDataFile);
      toast.show(fromDataFile ? 'حُذف السجل من ملف البيانات.' : 'أُزيلت اللوحة من النتيجة.', 'success');
      onChanged();
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    }
  };

  return (
    <ActionMenu
      visible
      title={plate}
      note={canEdit ? undefined : 'تعديل السجل متاح حين يعرض الفرز كل أعمدة البيانات.'}
      onClose={onClose}
      items={[
        canEdit && { label: 'تعديل بيانات اللوحة', icon: 'playlist-edit', tone: 'teal', onPress: () => onEdit(row) },
        {
          label: 'نسخ رقم اللوحة',
          icon: 'content-copy',
          onPress: () => void Clipboard.setStringAsync(plate).then(() => toast.show('تم نسخ اللوحة.', 'success')),
        },
        { label: 'مسح من نتيجة الفرز', icon: 'content-cut', onPress: () => void remove(false) },
        { label: 'مسح من الداتا نهائياً', icon: 'delete-forever', tone: 'danger', onPress: () => void remove(true) },
      ]}
    />
  );
}

const FIELDS: { key: keyof RecordEdit; label: string; icon: IconName; hint?: string }[] = [
  { key: 'rawPlate', label: 'رقم اللوحة *', icon: 'numeric' },
  { key: 'VehicleType', label: 'نوع / موديل المركبة', icon: 'car' },
  { key: 'District', label: 'الحي', icon: 'city' },
  { key: 'Street', label: 'الشارع', icon: 'road-variant' },
  { key: 'Location', label: 'الموقع', icon: 'map-outline', hint: 'رابط خرائط أو إحداثيات مثل 24.71, 46.67' },
  { key: 'RecordedAt', label: 'تاريخ التسجيل', icon: 'calendar-blank' },
  { key: 'RecorderName', label: 'اسم الراصد', icon: 'account' },
  { key: 'Notes', label: 'ملاحظات', icon: 'text' },
];

export function RecordEditSheet({ row, onClose, onSaved }: { row: ResultRow | null; onClose: () => void; onSaved: () => void }) {
  if (!row) return null;
  return <RecordEditForm key={row.matchResultId} row={row} onClose={onClose} onSaved={onSaved} />;
}

function RecordEditForm({ row, onClose, onSaved }: { row: ResultRow; onClose: () => void; onSaved: () => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const [edit, setEdit] = useState<RecordEdit>(() => recordEditFrom(row));
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!edit.rawPlate.trim()) return setProblem('رقم اللوحة مطلوب.');
    setBusy(true);
    setProblem(null);
    try {
      const result = await updateRecord(api(), row.historicalPlateId, edit);
      toast.show(
        result.syncedMatchResultsCount > 1 ? `تم حفظ السجل وتحديث ${formatNumber(result.syncedMatchResultsCount)} نتيجة فرز.` : 'تم حفظ السجل.',
        'success',
      );
      onSaved();
      onClose();
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible title="تعديل اللوحة" subtitle="يتغير السجل في ملف البيانات وفي كل نتيجة فرز ظهر فيها." icon="playlist-edit" iconTone="teal" onClose={onClose}>
      {FIELDS.map((f) => (
        <TextField
          key={f.key}
          label={f.label}
          icon={f.icon}
          hint={f.hint}
          value={edit[f.key]}
          onChangeText={(value) => setEdit((e) => ({ ...e, [f.key]: value }))}
          multiline={f.key === 'Notes'}
          editable={!busy}
          autoCorrect={false}
        />
      ))}
      <Problem text={problem} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="إلغاء" variant="quiet" disabled={busy} onPress={onClose} style={{ flex: 2 }} />
        <Button label="حفظ التعديلات" variant="teal" icon="content-save-outline" onPress={() => void save()} loading={busy} style={{ flex: 3 }} />
      </View>
    </Sheet>
  );
}

const REPORTS: { kind: ReportKind; label: string; name: string; icon: IconName; tone?: 'success' }[] = [
  { kind: 'full', label: 'التقرير الكامل', name: 'تقرير الفرز', icon: 'microsoft-excel' },
  { kind: 'matched', label: 'اللوحات المطابقة', name: 'المطابقة', icon: 'check-decagram', tone: 'success' },
  { kind: 'unmatched', label: 'غير المطابقة', name: 'غير المطابقة', icon: 'format-list-bulleted' },
];

/** Which report of a job to download or share; sharing also offers the totals as a WhatsApp message. */
export function ReportMenu({ request, onClose }: { request: { job: ReferralJob; action: 'download' | 'share' } | null; onClose: () => void }) {
  const toast = useToast();
  const startExport = useExport();
  if (!request) return null;
  const { job, action } = request;
  const sharing = action === 'share';
  const has: Record<ReportKind, boolean> = { full: true, matched: job.matchedPlatesCount > 0, unmatched: job.unmatchedPlatesCount > 0 };

  const whatsApp = async () => {
    try {
      await Linking.openURL((await whatsAppLink(api(), job.id)).shareUrl);
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    }
  };

  return (
    <ActionMenu
      visible
      title={sharing ? 'مشاركة النتائج' : 'تنزيل النتائج'}
      onClose={onClose}
      items={[
        ...REPORTS.map(
          (r) =>
            has[r.kind] && {
              label: `${sharing ? 'مشاركة' : 'تنزيل'} ${r.label}`,
              icon: r.icon,
              tone: r.tone,
              onPress: () =>
                startExport(
                  r.label,
                  exportFileName(r.name, 'xlsx'),
                  (target, signal) => exportReport(api(), job.id, r.kind, target, signal),
                  MIME.xlsx,
                  sharing ? 'share' : undefined,
                ),
            },
        ),
        sharing && { label: 'إرسال الأعداد على واتساب', icon: 'whatsapp', tone: 'success', onPress: () => void whatsApp() },
      ]}
    />
  );
}

export function AppendToCheckFileSheet({ jobId, onClose }: { jobId: string; onClose: () => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const checkFiles = useCheckFiles();
  const target = checkFiles.data ? activeCheckFile(checkFiles.data) : null;
  const missing = checkFiles.isSuccess && !target;
  const banks = useBanks(!missing);
  const [bankName, setBankName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const result = await appendJobToCheckFile(api(), jobId, bankName);
      toast.show(
        `أُضيفت ${formatNumber(result.appendedCount)} لوحة إلى ملف التشييك` +
          (result.skippedAlreadyInCheckFileCount ? `، وتُركت ${formatNumber(result.skippedAlreadyInCheckFileCount)} موجودة فيه مسبقاً.` : '.'),
        'success',
      );
      void queryClient.invalidateQueries({ queryKey: fileKeys.checkFiles });
      onClose();
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible
      title="إلحاق اللوحات بملف التشييك"
      subtitle="تُضاف كل لوحات العملية، المطابقة وغير المطابقة، باسم البنك الذي تختاره."
      icon="plus-box-multiple"
      iconTone="info"
      onClose={onClose}
    >
      {missing ? (
        <Banner tone="danger" message="لا يوجد ملف تشييك نشط. ارفع ملفاً أو فعّله أولاً، ثم ألحق اللوحات به." />
      ) : target ? (
        <Banner tone="success" message={`الملف المستهدف: ${target.fileName}`} />
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="label" weight="bold">
          اسم البنك / الجهة المستهدفة
        </AppText>
        {banks.data?.length ? <Badge text={`${formatNumber(banks.data.length)} بنك مسجل`} tone="primary" /> : null}
      </View>
      <TextField
        label="اسم البنك"
        hideLabel
        icon="bank"
        placeholder="اختر أو اكتب اسم البنك"
        value={bankName}
        onChangeText={setBankName}
        maxLength={150}
        editable={!missing && !busy}
        hint="اتركه فارغاً ليُسجَّل «غير محدد»."
      />
      {!missing && banks.data?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {banks.data.map((b) => (
            <Chip
              key={b.name}
              role="button"
              label={`${b.name} (${formatNumber(b.plateCount)})`}
              accessibilityLabel={b.name}
              selected={bankName === b.name}
              onPress={() => setBankName(bankName === b.name ? '' : b.name)}
            />
          ))}
        </View>
      ) : null}
      <Problem text={problem} />
      <Button label="تأكيد الإلحاق" icon="check" onPress={() => void submit()} loading={busy} disabled={missing} fullWidth />
    </Sheet>
  );
}
