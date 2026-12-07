// The sheets of a sort result (contract 8.4): row actions, the historical-record edit, and appending
// the job's plates to the active check file under a bank name.
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Banner, Button, Chip, Sheet, TextField, useConfirm, useToast } from '@/components/ui';
import { useBanks } from '@/features/files/queries';
import { formatNumber } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { appendJobToCheckFile, locationUrl, recordEditFrom, removeMatch, updateRecord, type FlatRow, type RecordEdit } from './results';

const Problem = ({ text }: { text: string | null }) => (text ? <Banner tone="danger" message={text} /> : null);

export function RowActionsSheet({
  jobId,
  row,
  canEdit,
  onClose,
  onEdit,
  onChanged,
  onCopy,
}: {
  jobId: string;
  row: FlatRow | null;
  canEdit: boolean;
  onClose: () => void;
  onEdit: (row: FlatRow) => void;
  onChanged: () => void;
  onCopy: (text: string, done: string) => void;
}) {
  const { spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  if (!row) return null;
  const plate = formatPlate(row.normalizedPlate);
  const location = locationUrl(row.dataColumns.Location);

  const remove = async (fromDataFile: boolean) => {
    onClose();
    const yes = await confirm(
      fromDataFile
        ? {
            title: 'حذف السجل من ملف البيانات؟',
            message: `يُحذف سجل ${plate} من «${row.dataFileName}» نهائياً، ولن يظهر في أي فرز قادم.`,
            confirmLabel: 'حذف نهائي',
            destructive: true,
          }
        : { title: 'إزالة من هذه النتيجة؟', message: `تُزال ${plate} من نتيجة هذا الفرز فقط، ويبقى السجل في ملف البيانات.`, confirmLabel: 'إزالة' },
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
    <Sheet visible title={plate} subtitle={`من ملف «${row.dataFileName}»`} icon="car-outline" onClose={onClose}>
      <View style={{ gap: spacing.sm }}>
        <Button label="نسخ اللوحة" icon="content-copy" variant="secondary" onPress={() => onCopy(plate, 'تم نسخ اللوحة.')} fullWidth />
        {location ? <Button label="فتح الموقع" icon="map-marker-outline" variant="secondary" onPress={() => void Linking.openURL(location)} fullWidth /> : null}
        {canEdit ? (
          <Button
            label="تعديل السجل"
            icon="pencil-outline"
            onPress={() => {
              onClose();
              onEdit(row);
            }}
            fullWidth
          />
        ) : (
          <AppText variant="caption" color="textMuted">
            تعديل السجل متاح حين يعرض الفرز كل أعمدة البيانات.
          </AppText>
        )}
        <Button label="إزالة من هذه النتيجة" icon="playlist-remove" variant="secondary" onPress={() => void remove(false)} fullWidth />
        <Button label="حذف من ملف البيانات نهائياً" icon="trash-can-outline" variant="danger" onPress={() => void remove(true)} fullWidth />
      </View>
    </Sheet>
  );
}

const FIELDS: { key: keyof RecordEdit; label: string; hint?: string }[] = [
  { key: 'rawPlate', label: 'رقم اللوحة' },
  { key: 'VehicleType', label: 'نوع السيارة' },
  { key: 'District', label: 'الحي' },
  { key: 'Street', label: 'الشارع' },
  { key: 'Location', label: 'الموقع', hint: 'رابط خرائط أو إحداثيات مثل 24.71, 46.67' },
  { key: 'RecordedAt', label: 'التاريخ' },
  { key: 'RecorderName', label: 'المسجل' },
  { key: 'Notes', label: 'ملاحظات' },
];

export function RecordEditSheet({ row, onClose, onSaved }: { row: FlatRow | null; onClose: () => void; onSaved: () => void }) {
  if (!row) return null;
  return <RecordEditForm key={row.matchResultId} row={row} onClose={onClose} onSaved={onSaved} />;
}

function RecordEditForm({ row, onClose, onSaved }: { row: FlatRow; onClose: () => void; onSaved: () => void }) {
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
    <Sheet visible title="تعديل السجل" icon="pencil-outline" iconTone="warning" onClose={onClose}>
      <View style={{ gap: spacing.md }}>
        {FIELDS.map((f) => (
          <TextField
            key={f.key}
            label={f.label}
            hint={f.hint}
            value={edit[f.key]}
            onChangeText={(value) => setEdit((e) => ({ ...e, [f.key]: value }))}
            multiline={f.key === 'Notes'}
            autoCorrect={false}
          />
        ))}
        <AppText variant="caption" color="textMuted">
          يتغير السجل في ملف البيانات وفي كل نتيجة فرز ظهر فيها.
        </AppText>
        <Problem text={problem} />
        <Button label="حفظ" icon="content-save-outline" onPress={() => void save()} loading={busy} fullWidth />
      </View>
    </Sheet>
  );
}

export function AppendToCheckFileSheet({ jobId, visible, onClose }: { jobId: string; visible: boolean; onClose: () => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const banks = useBanks(visible);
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
      onClose();
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} title="إضافة اللوحات إلى ملف التشييك" icon="file-check-outline" iconTone="teal" onClose={onClose}>
      <View style={{ gap: spacing.md }}>
        <AppText color="textMuted">تُضاف كل لوحات هذه العملية (المطابقة وغير المطابقة) إلى ملف التشييك النشط باسم البنك الذي تختاره.</AppText>
        <TextField label="اسم البنك" icon="bank-outline" value={bankName} onChangeText={setBankName} maxLength={150} hint="اتركه فارغاً ليُسجَّل «غير محدد»." />
        {banks.data?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {banks.data.map((b) => (
              <Chip key={b.name} role="button" icon="bank-outline" label={b.name} selected={bankName === b.name} onPress={() => setBankName(b.name)} />
            ))}
          </View>
        ) : null}
        <Problem text={problem} />
        <Button label="إضافة" icon="plus" onPress={() => void submit()} loading={busy} fullWidth />
      </View>
    </Sheet>
  );
}
