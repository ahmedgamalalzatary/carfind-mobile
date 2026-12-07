// Edit one archive row (contract 6): plate, type, notes and recorder for this row; district and street
// for this row or the whole recording it came from. A changed plate is checked again by the server.
import { useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Banner, Button, Choices, Sheet, TextField, useToast } from '@/components/ui';
import { editRowProblem } from '@/features/checks/rules';
import { formatPlate, parsePlate, toApiPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { updateArchiveRow, type ArchiveRow } from './archive';

const SCOPES = [
  ['one', 'هذا الصف فقط'],
  ['all', 'التسجيل كاملاً'],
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
    <Sheet visible title="تعديل الصف" icon="pencil-outline" iconTone="warning" onClose={onClose}>
      <View style={{ gap: spacing.md }}>
        <TextField label="رقم اللوحة" value={plate} onChangeText={setPlate} autoCorrect={false} />
        <TextField label="نوع المركبة" value={vehicleType} onChangeText={setVehicleType} />
        <TextField label="الحي" value={district} onChangeText={setDistrict} maxLength={150} />
        <TextField label="الشارع" value={street} onChangeText={setStreet} maxLength={150} />
        {row.sourceSessionId ? (
          <View style={{ gap: spacing.xs }}>
            <AppText variant="label" color="textMuted">
              تطبيق الحي والشارع على
            </AppText>
            <Choices role="radio" options={SCOPES} value={wholeSession ? 'all' : 'one'} onChange={(v) => setWholeSession(v === 'all')} />
          </View>
        ) : null}
        <TextField label="ملاحظات" value={notes} onChangeText={setNotes} multiline />
        <TextField label="اسم المسجل" value={recorderName} onChangeText={setRecorderName} maxLength={200} />
        {problem ? <Banner tone="danger" message={problem} /> : null}
        <Button label="حفظ" icon="content-save-outline" onPress={() => void save()} loading={busy} fullWidth />
      </View>
    </Sheet>
  );
}
