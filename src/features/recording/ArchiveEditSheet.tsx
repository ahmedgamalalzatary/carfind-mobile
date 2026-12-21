// Edit one archive row (contract 6): plate, type, notes and recorder for this row; district and street
// for this row or the whole recording it came from. A changed plate is checked again by the server.
import { useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { Banner, Button, Choices, Sheet, TextField, useToast } from '@/components/ui';
import { editRowProblem } from '@/features/checks/rules';
import { formatPlate, parsePlate, toApiPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { updateArchiveRow, type ArchiveRow } from './archive';

const SCOPES = [
  ['one', 'صف واحد فقط', 'table-row'],
  ['all', 'كامل الجلسة', 'table-multiple'],
] as const;

export function ArchiveEditSheet({ row, onClose, onSaved }: { row: ArchiveRow | null; onClose: () => void; onSaved: () => void }) {
  if (!row) return null;
  return <ArchiveEditForm key={row.id} row={row} onClose={onClose} onSaved={onSaved} />;
}

function ArchiveEditForm({ row, onClose, onSaved }: { row: ArchiveRow; onClose: () => void; onSaved: () => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const [plate, setPlate] = useState(formatPlate(row.normalizedPlate));
  const [vehicleType, setVehicleType] = useState(row.vehicleType ?? '');
  const [district, setDistrict] = useState(row.district ?? '');
  const [street, setStreet] = useState(row.street ?? '');
  const [notes, setNotes] = useState(row.notes ?? '');
  const [recorderName, setRecorderName] = useState(row.recorderName ?? '');
  const [wholeSession, setWholeSession] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const issue = editRowProblem({ plate, vehicleType, district, street, recorderName, wholeSession });
    setProblem(issue);
    if (issue) return;
    setBusy(true);
    try {
      await updateArchiveRow(api(), row.id, {
        rawPlate: toApiPlate(parsePlate(plate)),
        vehicleType,
        district,
        street,
        notes,
        recorderName,
        applyDistrictStreetToWholeSession: wholeSession,
      });
      toast.show(wholeSession ? 'تم الحفظ وتطبيق الحي والشارع على التسجيل كاملاً.' : 'تم حفظ التعديل.', 'success');
      onSaved();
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
      title="تعديل بيانات اللوحة"
      subtitle={row.sourceSessionId ? 'لوحة من جلسة تسجيل' : 'سجل في أرشيف اللوحات'}
      icon="playlist-edit"
      iconTone="teal"
      onClose={onClose}
    >
      {row.sourceSessionId ? (
        <>
          <Choices role="tab" options={SCOPES} value={wholeSession ? 'all' : 'one'} onChange={(v) => setWholeSession(v === 'all')} />
          {wholeSession ? <Banner tone="info" message="يُطبَّق الحي والشارع على كل لوحات الجلسة، وباقي الحقول على هذا السجل فقط." /> : null}
        </>
      ) : null}
      <TextField label="رقم اللوحة" icon="numeric" value={plate} onChangeText={setPlate} autoCorrect={false} />
      <TextField label="نوع السيارة" icon="car" value={vehicleType} onChangeText={setVehicleType} />
      <TextField label="الحي" icon="city" value={district} onChangeText={setDistrict} maxLength={150} />
      <TextField label="الشارع" icon="road-variant" value={street} onChangeText={setStreet} maxLength={150} />
      <TextField label="اسم المسجل" icon="account" value={recorderName} onChangeText={setRecorderName} maxLength={200} />
      <TextField label="ملاحظات" icon="text" value={notes} onChangeText={setNotes} multiline />
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="إلغاء" variant="quiet" disabled={busy} onPress={onClose} style={{ flex: 2 }} />
        <Button
          label={wholeSession ? 'حفظ وتحديث الجلسة' : 'حفظ هذا السجل'}
          icon={wholeSession ? 'check-all' : 'check'}
          onPress={() => void save()}
          loading={busy}
          style={{ flex: 4, paddingHorizontal: spacing.sm }}
        />
      </View>
    </Sheet>
  );
}
