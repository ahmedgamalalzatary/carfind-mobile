// Quick-add a plate to the archive (contract 6). The server has no archive insert: a manual check of a
// recording (`/recording-sessions/manual-check`) checks the plate and archives it, with the current
// position. That route needs the district and street too.
import { useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Button, Card, Sheet, TextField } from '@/components/ui';
import { CheckResultSheet, type CheckOutcome } from '@/features/checks/CheckResultSheet';
import { useLocationGuard } from '@/features/location/LocationGuard';
import { PlateInput, type PlateValue } from '@/features/plates/PlateInput';
import { alerts } from '@/lib/alerts';
import { parsePlate, plateError, toApiPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { recordingManualCheck } from './api';

export function QuickAddSheet({ visible, onClose, onAdded }: { visible: boolean; onClose: () => void; onAdded: () => void }) {
  const { spacing } = useTheme();
  const getFix = useLocationGuard();
  const [plate, setPlate] = useState<PlateValue>({ plate: parsePlate(''), error: plateError(parsePlate('')) });
  const [inputKey, setInputKey] = useState(0);
  const [recorderName, setRecorderName] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [district, setDistrict] = useState('');
  const [street, setStreet] = useState('');
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);

  const submit = async () => {
    setTried(true);
    setProblem(null);
    if (plate.error) return;
    if (!recorderName.trim()) return setProblem('اكتب اسم المسجل.');
    if (!district.trim() || !street.trim()) return setProblem('اكتب الحي والشارع.');
    setBusy(true);
    try {
      const fix = await getFix();
      if (!fix) return;
      const result = await recordingManualCheck(api(), {
        recorderName,
        district,
        street,
        excelSheetName: '',
        plateNumber: toApiPlate(plate.plate),
        vehicleType,
        latitude: fix.latitude,
        longitude: fix.longitude,
      });
      onAdded();
      onClose();
      // Ready for the next plate; the recorder and the place stay.
      setInputKey((k) => k + 1);
      setPlate({ plate: parsePlate(''), error: plateError(parsePlate('')) });
      setVehicleType('');
      setTried(false);
      setOutcome({ plate: { ...result.plate, checkedAt: result.plate.recordedAt }, district, street });
      if (result.plate.isMatched) void alerts.wanted();
      else alerts.clean();
    } catch (error) {
      setProblem(toApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Sheet visible={visible} title="إضافة لوحة إلى الأرشيف" onClose={onClose}>
        <View style={{ gap: spacing.md }}>
          <PlateInput key={inputKey} onChange={setPlate} showErrors={tried} />
          <TextField label="اسم المسجل *" value={recorderName} onChangeText={setRecorderName} maxLength={200} />
          <TextField label="نوع المركبة (اختياري)" value={vehicleType} onChangeText={setVehicleType} />
          <TextField label="الحي *" value={district} onChangeText={setDistrict} maxLength={150} />
          <TextField label="الشارع *" value={street} onChangeText={setStreet} maxLength={150} />
          <AppText variant="caption" color="textMuted">
            تُفحص اللوحة على ملف التشييك النشط ويُسجَّل موقعك الحالي معها.
          </AppText>
          {problem ? (
            <Card tone="danger" accessibilityRole="alert">
              <AppText>{problem}</AppText>
            </Card>
          ) : null}
          <Button label="إضافة" onPress={() => void submit()} loading={busy} fullWidth />
        </View>
      </Sheet>
      <CheckResultSheet outcome={outcome} onClose={() => setOutcome(null)} />
    </>
  );
}
