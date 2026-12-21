// "إدراج لوحات" (contract 6): a plate typed in, before or during a recording, checked at once with the
// current position and the recording's details. The seventh box checks by itself. A wanted plate pauses the
// recording and sounds the alarm; a clean one is a short message, so the next can be typed right away.
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Badge, Banner, Button, Card, Divider, Icon, IconTile, TextField, useToast } from '@/components/ui';
import { hasPermission } from '@/features/account/permissions';
import { useMyPermissions } from '@/features/auth/queries';
import { CheckResultSheet, type CheckOutcome } from '@/features/checks/CheckResultSheet';
import type { GpsState } from '@/features/live/hooks';
import { useLocationGuard } from '@/features/location/LocationGuard';
import { PlateInput, type PlateValue } from '@/features/plates/PlateInput';
import { alerts } from '@/lib/alerts';
import { tick } from '@/lib/haptics';
import { formatPlate, parsePlate, plateError, toApiPlate } from '@/lib/plate';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { recordingManualCheck } from './api';
import { missingInfo, type RecordingInfo } from './rules';

const empty = (): PlateValue => ({ plate: parsePlate(''), error: plateError(parsePlate('')) });

type Props = {
  info: RecordingInfo;
  gps: { state: GpsState; fix: () => Promise<void> };
  onWanted: () => void;
  /** Shows what is missing in the cards above. */
  onFill: () => void;
  /** The plate is in the archive now. */
  onInserted: () => void;
};

export function RecordingManualCheck({ info, gps, onWanted, onFill, onInserted }: Props) {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const getFix = useLocationGuard();
  const role = useSession((s) => s.session?.user.role);
  const permissions = useMyPermissions();
  const [open, setOpen] = useState(false);
  const [plate, setPlate] = useState<PlateValue>(empty);
  const [inputKey, setInputKey] = useState(0);
  const [vehicleType, setVehicleType] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const busyRef = useRef(false);

  // The server checks with the check permission (the super admin always may).
  if (role !== 'SuperAdmin' && !hasPermission(permissions.data, 'canCheck')) return null;

  const missing = missingInfo(info);
  const noGps = gps.state !== 'ready' && gps.state !== 'checking';
  const locked = missing.length > 0;
  const tone = locked ? 'warning' : noGps ? 'danger' : 'primary';

  const submit = async (value: PlateValue) => {
    if (busyRef.current) return;
    setTried(true);
    if (value.error) return;
    busyRef.current = true;
    setBusy(true);
    tick.medium();
    try {
      const fix = await getFix();
      if (!fix) return;
      const { plate: row } = await recordingManualCheck(api(), {
        ...info,
        plateNumber: toApiPlate(value.plate),
        vehicleType,
        latitude: fix.latitude,
        longitude: fix.longitude,
      });
      onInserted();
      if (row.isMatched) {
        onWanted();
        setOutcome({ plate: { ...row, checkedAt: row.recordedAt }, district: info.district, street: info.street });
        void alerts.wanted();
      } else {
        toast.show(`${formatPlate(row.normalizedPlate)}: غير مطلوبة، وأُضيفت إلى الأرشيف.`, 'info');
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
    <Card style={tone === 'primary' ? null : { borderColor: `${colors[tone]}73` }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="إدراج لوحات"
        accessibilityState={{ expanded: open }}
        hitSlop={spacing.sm}
        onPress={() => {
          tick.selection();
          setOpen((v) => !v);
        }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
      >
        <IconTile name={locked ? 'lock-outline' : 'keyboard-outline'} tone={locked ? 'warning' : 'primary'} size={36} />
        <AppText weight="bold">إدراج لوحات</AppText>
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.xs }}>
          {locked ? (
            <Badge text="أكمل البيانات أولاً" tone="warning" icon="lock" />
          ) : noGps ? (
            <Badge text="GPS مغلق" tone="danger" icon="map-marker-off" />
          ) : (
            <Badge text="فحص فوري" tone="primary" icon="map-marker" />
          )}
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={24} color="textMuted" />
      </Pressable>
      {open ? (
        <>
          <Divider />
          {locked ? (
            <Banner tone="warning" message={`أكمل أولاً: ${missing.join('، ')}.`} action={{ label: 'إكمال', onPress: onFill }} />
          ) : noGps ? (
            <Banner tone="danger" message="الموقع (GPS) غير مفعّل. شغّله لإدراج اللوحات." action={{ label: 'تشغيل', onPress: () => void gps.fix() }} />
          ) : null}
          <TextField
            label="نوع السيارة (اختياري)"
            hideLabel
            icon="car"
            placeholder="نوع السيارة (اختياري)"
            value={vehicleType}
            onChangeText={setVehicleType}
            editable={!locked && !noGps}
          />
          <PlateInput
            key={inputKey}
            // Ready for the next plate once one is done.
            autoFocus={inputKey > 0 && !outcome}
            onChange={setPlate}
            onComplete={(value) => void submit(value)}
            onSubmit={() => void submit(plate)}
            showErrors={tried}
            disabled={locked || noGps || busy}
          />
          <Button label="فحص اللوحة" icon="shield-search" onPress={() => void submit(plate)} loading={busy} disabled={locked || noGps} fullWidth />
          <AppText variant="caption" color="textMuted" align="center">
            تُفحص اللوحة تلقائياً عند اكتمال الخانات السبع.
          </AppText>
        </>
      ) : null}
      <CheckResultSheet outcome={outcome} onClose={() => setOutcome(null)} />
    </Card>
  );
}
