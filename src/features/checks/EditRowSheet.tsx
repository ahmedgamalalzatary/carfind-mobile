// Edit one checked plate (contract 5): plate and type for this row; district and street for this
// row or the whole session; the recorder name always belongs to the session (server rule).
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Button, Card, Sheet, TextField, useToast } from '@/components/ui';
import { formatPlate, parsePlate, toApiPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { updateRow } from './api';
import { refreshChecks } from './queries';
import { editRowProblem, type CheckRow } from './rules';

export function EditRowSheet({ row, onClose }: { row: CheckRow | null; onClose: () => void }) {
  if (!row) return null;
  return <EditRowForm key={row.id} row={row} onClose={onClose} />;
}

function EditRowForm({ row, onClose }: { row: CheckRow; onClose: () => void }) {
  const { colors, radius, spacing } = useTheme();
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

  const scopes = [
    [false, 'هذه اللوحة فقط'],
    [true, 'الجلسة كاملة'],
  ] as const;

  return (
    <Sheet visible title="تعديل اللوحة" onClose={onClose}>
      <View style={{ gap: spacing.md }}>
        <TextField label="رقم اللوحة" value={plate} onChangeText={setPlate} autoCorrect={false} />
        <TextField label="نوع المركبة" value={vehicleType} onChangeText={setVehicleType} />
        <TextField label="الحي" value={district} onChangeText={setDistrict} maxLength={150} />
        <TextField label="الشارع" value={street} onChangeText={setStreet} maxLength={150} />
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
        <TextField
          label="اسم المسجل"
          value={recorderName}
          onChangeText={setRecorderName}
          maxLength={200}
          hint="يتغير على الجلسة كلها."
        />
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
