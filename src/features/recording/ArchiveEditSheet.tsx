// Edit one archive row (contract 6): plate, type, notes and recorder for this row; district and street
// for this row or the whole recording it came from. A changed plate is checked again by the server.
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Button, Card, Sheet, TextField, useToast } from '@/components/ui';
import { editRowProblem } from '@/features/checks/rules';
import { formatPlate, parsePlate, toApiPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { updateArchiveRow, type ArchiveRow } from './archive';

export function ArchiveEditSheet({ row, onClose, onSaved }: { row: ArchiveRow | null; onClose: () => void; onSaved: () => void }) {
  if (!row) return null;
  return <ArchiveEditForm key={row.id} row={row} onClose={onClose} onSaved={onSaved} />;
}

function ArchiveEditForm({ row, onClose, onSaved }: { row: ArchiveRow; onClose: () => void; onSaved: () => void }) {
  const { colors, radius, spacing } = useTheme();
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

  const scopes = [
    [false, 'هذا الصف فقط'],
    [true, 'التسجيل كاملاً'],
  ] as const;

  return (
    <Sheet visible title="تعديل الصف" onClose={onClose}>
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
            <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: spacing.sm }}>
              {scopes.map(([value, label]) => (
                <Pressable
                  key={label}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: wholeSession === value }}
                  onPress={() => setWholeSession(value)}
                  style={{
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
                    borderRadius: radius.pill,
                    borderWidth: 1,
                    borderColor: wholeSession === value ? colors.primary : colors.border,
                    backgroundColor: wholeSession === value ? colors.primarySoft : colors.surface,
                  }}
                >
                  <AppText variant="label" color={wholeSession === value ? 'primary' : 'textMuted'}>
                    {label}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
        <TextField label="ملاحظات" value={notes} onChangeText={setNotes} multiline />
        <TextField label="اسم المسجل" value={recorderName} onChangeText={setRecorderName} maxLength={200} />
        {problem ? (
          <Card tone="danger" accessibilityRole="alert">
            <AppText>{problem}</AppText>
          </Card>
        ) : null}
        <Button label="حفظ" onPress={() => void save()} loading={busy} fullWidth />
      </View>
    </Sheet>
  );
}
