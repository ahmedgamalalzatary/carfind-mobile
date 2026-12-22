// Edit one checked plate (contract 5): plate and type for this row; district and street for this
// row or the whole session; the recorder name always belongs to the session (server rule).
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { Banner, Button, Choices, Sheet, TextField, useToast } from '@/components/ui';
import { formatPlate, parsePlate, toApiPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { updateRow } from './api';
import { refreshChecks } from './queries';
import { editRowProblem, type CheckRow } from './rules';

const SCOPES = [
  ['one', 'صف واحد فقط', 'table-row'],
  ['all', 'كامل الجلسة', 'table-multiple'],
] as const;

export function EditRowSheet({ row, onClose }: { row: CheckRow | null; onClose: () => void }) {
  if (!row) return null;
  return <EditRowForm key={row.id} row={row} onClose={onClose} />;
}

function EditRowForm({ row, onClose }: { row: CheckRow; onClose: () => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [plate, setPlate] = useState(formatPlate(row.normalizedPlate));
  const [vehicleType, setVehicleType] = useState(row.vehicleType ?? '');
  const [district, setDistrict] = useState(row.district ?? '');
  const [street, setStreet] = useState(row.street ?? '');
  const [recorderName, setRecorderName] = useState(row.recorderName ?? '');
  const [wholeSession, setWholeSession] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const input = { plate, vehicleType, district, street, recorderName, wholeSession };
    const issue = editRowProblem(input);
    setProblem(issue);
    if (issue) return;
    setBusy(true);
    try {
      await updateRow(api(), row.id, {
        rawPlate: toApiPlate(parsePlate(plate)),
        vehicleType,
        district,
        street,
        // Sent only when changed: it renames the recorder on the whole session.
        recorderName: recorderName.trim() !== (row.recorderName ?? '') ? recorderName : undefined,
        applyDistrictStreetToWholeSession: wholeSession,
      });
      toast.show(wholeSession ? 'تم حفظ اللوحة وتطبيق الحي والشارع على الجلسة كاملة.' : 'تم حفظ التعديل.', 'success');
      void refreshChecks(queryClient);
      onClose();
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible title="تعديل بيانات اللوحة" subtitle="لوحة من جلسة تشييك" icon="playlist-edit" iconTone="teal" onClose={onClose}>
      <Choices role="tab" options={SCOPES} value={wholeSession ? 'all' : 'one'} onChange={(v) => setWholeSession(v === 'all')} />
      {wholeSession ? <Banner tone="info" message="يُطبَّق الحي والشارع على كل لوحات الجلسة، ورقم اللوحة ونوعها على هذه اللوحة فقط." /> : null}
      <TextField label="رقم اللوحة" icon="numeric" value={plate} onChangeText={setPlate} autoCorrect={false} />
      <TextField label="نوع السيارة" icon="car" value={vehicleType} onChangeText={setVehicleType} />
      <TextField label="الحي" icon="city" value={district} onChangeText={setDistrict} maxLength={150} />
      <TextField label="الشارع" icon="road-variant" value={street} onChangeText={setStreet} maxLength={150} />
      <TextField label="اسم المسجل" icon="account" value={recorderName} onChangeText={setRecorderName} maxLength={200} hint="يتغير على الجلسة كلها." />
      {problem ? <Banner tone="danger" message={problem} /> : null}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="إلغاء" variant="quiet" disabled={busy} onPress={onClose} style={{ flex: 2 }} />
        <Button
          label={wholeSession ? 'تطبيق على كامل الجلسة' : 'حفظ التعديلات'}
          icon={wholeSession ? 'check-all' : 'check'}
          onPress={() => void save()}
          loading={busy}
          style={{ flex: 4, paddingHorizontal: spacing.sm }}
        />
      </View>
    </Sheet>
  );
}
