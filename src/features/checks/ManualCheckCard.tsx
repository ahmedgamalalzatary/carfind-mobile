// Manual check (contract 5): type one plate, take a fresh GPS fix, and get wanted or clean at once.
// The server opens and closes a one-plate session for it.
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Badge, Banner, Button, Card, Divider, SectionHeader, TextField, useToast } from '@/components/ui';
import { useCheckFiles } from '@/features/files/queries';
import { activeCheckFile } from '@/features/files/rules';
import { useLocationGuard } from '@/features/location/LocationGuard';
import { PlateInput, type PlateValue } from '@/features/plates/PlateInput';
import { alerts } from '@/lib/alerts';
import { parsePlate, plateError, toApiPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { manualCheck } from './api';
import { CheckResultSheet, type CheckOutcome } from './CheckResultSheet';
import { refreshChecks } from './queries';

export const NO_ACTIVE_REFERENCE =
  'لا يوجد ملف تشييك نشط، فلا يمكن معرفة إن كانت اللوحة مطلوبة. فعّل ملفاً من «ملفات التشييك» أولاً.';

export function ManualCheckCard() {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const getFix = useLocationGuard();
  const checkFiles = useCheckFiles();
  const [plate, setPlate] = useState<PlateValue>({ plate: parsePlate(''), error: plateError(parsePlate('')) });
  const [inputKey, setInputKey] = useState(0);
  const [vehicleType, setVehicleType] = useState('');
  const [more, setMore] = useState(false);
  const [recorderName, setRecorderName] = useState('');
  const [district, setDistrict] = useState('');
  const [street, setStreet] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const busyRef = useRef(false);

  const reference = checkFiles.data ? activeCheckFile(checkFiles.data) : null;
  const noReference = checkFiles.isSuccess && !reference;

  const submit = async () => {
    if (busyRef.current) return;
    setTried(true);
    if (plate.error || noReference) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const fix = await getFix();
      if (!fix) return;
      const result = await manualCheck(api(), {
        plateNumber: toApiPlate(plate.plate),
        vehicleType,
        recorderName,
        district,
        street,
        latitude: fix.latitude,
        longitude: fix.longitude,
      });
      setOutcome({ plate: result.plate, district, street });
      if (result.plate.isMatched) void alerts.wanted();
      else alerts.clean();
      // Ready for the next plate; the session details stay.
      setInputKey((k) => k + 1);
      setPlate({ plate: parsePlate(''), error: plateError(parsePlate('')) });
      setVehicleType('');
      setTried(false);
      void refreshChecks(queryClient);
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <Card style={{ borderColor: `${colors.teal}70` }}>
      <SectionHeader
        title="تشييك يدوي"
        subtitle={reference ? `المرجع النشط: ${reference.fileName}` : 'أدخل لوحة واحدة لفحصها الآن'}
        icon="playlist-edit"
        tone="teal"
        trailing={<Badge text="فحص فوري" tone="teal" />}
      />
      <Divider />
      {noReference ? <Banner tone="warning" message={NO_ACTIVE_REFERENCE} /> : null}

      <PlateInput key={inputKey} onChange={setPlate} showErrors={tried} />
      <TextField label="نوع المركبة (اختياري)" icon="car-outline" value={vehicleType} onChangeText={setVehicleType} />

      <Button
        label={more ? 'إخفاء بيانات الجلسة' : 'بيانات الجلسة (اختياري)'}
        variant="ghost"
        size="sm"
        icon={more ? 'chevron-up' : 'chevron-down'}
        onPress={() => setMore((v) => !v)}
      />
      {more ? (
        <View style={{ gap: spacing.sm }}>
          <TextField label="اسم المسجل" value={recorderName} onChangeText={setRecorderName} maxLength={200} />
          <TextField label="الحي" value={district} onChangeText={setDistrict} maxLength={150} />
          <TextField label="الشارع" value={street} onChangeText={setStreet} maxLength={150} />
        </View>
      ) : null}

      <Button label="تشييك" icon="shield-search" onPress={() => void submit()} loading={busy} disabled={noReference} fullWidth />
      <AppText variant="caption" color="textMuted" align="center">
        يُسجَّل موقعك الحالي مع اللوحة.
      </AppText>

      <CheckResultSheet outcome={outcome} onClose={() => setOutcome(null)} />
    </Card>
  );
}
