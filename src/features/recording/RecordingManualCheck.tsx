// A plate typed in during a recording (contract 6): checked at once with the current position and the
// session's info. A wanted plate pauses the recording and sounds the alarm.
import { useRef, useState } from 'react';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { Button, Card, SectionHeader, TextField, useToast } from '@/components/ui';
import { useMyPermissions } from '@/features/auth/queries';
import { hasPermission } from '@/features/account/permissions';
import { CheckResultSheet, type CheckOutcome } from '@/features/checks/CheckResultSheet';
import { useLocationGuard } from '@/features/location/LocationGuard';
import { PlateInput, type PlateValue } from '@/features/plates/PlateInput';
import { alerts } from '@/lib/alerts';
import { parsePlate, plateError, toApiPlate } from '@/lib/plate';
import { useSession } from '@/stores/session';

import { recordingManualCheck } from './api';
import type { RecordingInfo } from './rules';

const empty = (): PlateValue => ({ plate: parsePlate(''), error: plateError(parsePlate('')) });

export function RecordingManualCheck({ info, onWanted }: { info: RecordingInfo; onWanted: () => void }) {
  const toast = useToast();
  const getFix = useLocationGuard();
  const role = useSession((s) => s.session?.user.role);
  const permissions = useMyPermissions();
  const [plate, setPlate] = useState<PlateValue>(empty);
  const [inputKey, setInputKey] = useState(0);
  const [vehicleType, setVehicleType] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const busyRef = useRef(false);

  // The server checks with the check permission (the super admin always may).
  if (role !== 'SuperAdmin' && !hasPermission(permissions.data, 'canCheck')) return null;

  const submit = async () => {
    if (busyRef.current) return;
    setTried(true);
    if (plate.error) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const fix = await getFix();
      if (!fix) return;
      const result = await recordingManualCheck(api(), {
        ...info,
        plateNumber: toApiPlate(plate.plate),
        vehicleType,
        latitude: fix.latitude,
        longitude: fix.longitude,
      });
      const row = result.plate;
      setOutcome({ plate: { ...row, checkedAt: row.recordedAt }, district: info.district, street: info.street });
      if (row.isMatched) {
        onWanted();
        void alerts.wanted();
      } else {
        alerts.clean();
      }
      setInputKey((k) => k + 1);
      setPlate(empty());
      setVehicleType('');
      setTried(false);
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <Card>
      <SectionHeader title="إضافة لوحة يدوياً" subtitle="تُفحص فوراً بموقعك الحالي وبيانات التسجيل" icon="playlist-plus" tone="teal" />
      <PlateInput key={inputKey} onChange={setPlate} showErrors={tried} />
      <TextField label="نوع المركبة (اختياري)" icon="car-outline" value={vehicleType} onChangeText={setVehicleType} />
      <Button label="تشييك اللوحة" icon="shield-search" onPress={() => void submit()} loading={busy} fullWidth />
      <CheckResultSheet outcome={outcome} onClose={() => setOutcome(null)} />
    </Card>
  );
}
