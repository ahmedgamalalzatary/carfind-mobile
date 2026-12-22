// "الإدراج والتشييك اليدوي" (contract 5), the first app's teal card: one plate typed in and checked at once
// with a fresh GPS fix. The seventh box checks by itself. The server opens and closes a one-plate session for
// it. A wanted plate opens the page's popup with the alarm; a clean one is a short message, so the next plate
// can be typed right away. Either goes into the live table.
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Badge, Banner, Button, CollapsibleCard, TextField, useToast } from '@/components/ui';
import { useCheckFiles } from '@/features/files/queries';
import { activeCheckFile } from '@/features/files/rules';
import type { GpsState } from '@/features/live/hooks';
import type { SessionInfo } from '@/features/live/rules';
import { useLiveStore } from '@/features/live/store';
import { useLocationGuard } from '@/features/location/LocationGuard';
import { PlateInput, type PlateValue } from '@/features/plates/PlateInput';
import { alerts } from '@/lib/alerts';
import { tick } from '@/lib/haptics';
import { formatPlate, parsePlate, plateError, toApiPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { manualCheck } from './api';
import { refreshChecks } from './queries';

export const NO_ACTIVE_REFERENCE =
  'لا يوجد ملف تشييك نشط، فلا يمكن معرفة إن كانت اللوحة مطلوبة. فعّل ملفاً من «ملفات التشييك» أولاً.';

const empty = (): PlateValue => ({ plate: parsePlate(''), error: plateError(parsePlate('')) });

type Props = {
  open: boolean;
  onToggle: () => void;
  /** The session details typed above; they are saved with the plate. */
  info: SessionInfo;
  gps: { state: GpsState; fix: () => Promise<void> };
};

export function ManualCheckCard({ open, onToggle, info, gps }: Props) {
  const { colors } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const getFix = useLocationGuard();
  const checkFiles = useCheckFiles();
  const [plate, setPlate] = useState<PlateValue>(empty);
  const [inputKey, setInputKey] = useState(0);
  const [typeNext, setTypeNext] = useState(false);
  const [vehicleType, setVehicleType] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const noReference = checkFiles.isSuccess && !activeCheckFile(checkFiles.data);
  const noGps = gps.state !== 'ready' && gps.state !== 'checking';
  const locked = noReference || noGps;

  const submit = async (value: PlateValue) => {
    if (busyRef.current || locked) return;
    setTried(true);
    if (value.error) return;
    busyRef.current = true;
    setBusy(true);
    tick.medium();
    try {
      const fix = await getFix();
      if (!fix) return;
      const { plate: checked, sessionId } = await manualCheck(api(), {
        ...info,
        plateNumber: toApiPlate(value.plate),
        vehicleType,
        latitude: fix.latitude,
        longitude: fix.longitude,
      });
      useLiveStore.getState().plateChecked(checked, Date.now(), {
        sessionId,
        district: info.district.trim() || null,
        street: info.street.trim() || null,
        recorderName: info.recorderName.trim() || null,
      });
      if (checked.isMatched) {
        void alerts.wanted();
      } else {
        toast.show(`${formatPlate(checked.normalizedPlate)}: سليمة، غير مطلوبة.`, 'success');
        alerts.clean();
      }
      // Ready for the next plate; the session details stay.
      setInputKey((k) => k + 1);
      setTypeNext(!checked.isMatched);
      setPlate(empty());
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
    <CollapsibleCard
      title="الإدراج والتشييك اليدوي"
      subtitle="إدخال وفحص لوحة محددة يدوياً للمطابقة الآن"
      icon="playlist-edit"
      tone="teal"
      badge={noGps ? <Badge text="GPS مغلق" tone="danger" icon="map-marker-off" /> : <Badge text="فحص فوري" tone="teal" />}
      open={open}
      onToggle={() => {
        tick.selection();
        onToggle();
      }}
      style={noGps ? { borderColor: `${colors.danger}73` } : null}
    >
      {noReference ? (
        <Banner tone="warning" message={NO_ACTIVE_REFERENCE} />
      ) : noGps ? (
        <Banner tone="danger" message="الموقع (GPS) غير مفعّل. شغّله لفحص اللوحات." action={{ label: 'تشغيل الموقع', onPress: () => void gps.fix() }} />
      ) : null}
      <TextField
        label="نوع المركبة (اختياري)"
        hideLabel
        icon="car"
        placeholder="نوع المركبة (اختياري)"
        value={vehicleType}
        onChangeText={setVehicleType}
        editable={!locked}
      />
      <PlateInput
        key={inputKey}
        // Ready for the next plate, unless the popup of a wanted one is open.
        autoFocus={typeNext}
        onChange={setPlate}
        onComplete={(value) => void submit(value)}
        onSubmit={() => void submit(plate)}
        showErrors={tried}
        disabled={locked || busy}
      />
      <Button label="تشييك" icon="shield-search" variant="teal" onPress={() => void submit(plate)} loading={busy} disabled={locked} fullWidth />
      <AppText variant="caption" color="textMuted" align="center">
        تُفحص اللوحة تلقائياً عند اكتمال الخانات السبع، ويُسجَّل معها موقعك الحالي.
      </AppText>
    </CollapsibleCard>
  );
}
