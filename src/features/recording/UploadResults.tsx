// What happens to an upload after the user moved on (contract 6): a toast when the transcription is
// done or failed, and a popup with the wanted plates. Mounted once for the whole signed-in area.
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { AppText, Badge, Button, Card, Divider, IconTile, InfoChips, PlateTag, Popup, useToast } from '@/components/ui';
import { MapLinkButton } from '@/features/checks/CheckResultSheet';
import { alerts } from '@/lib/alerts';
import { formatDateTime, formatNumber } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { recordingUploads, type RecordingUploads } from './pending';
import { refreshRecordings } from './queries';
import { uploadDoneMessage, type RecordedPlate } from './rules';

export const MATCHED_TITLE = 'تم رصد لوحات مطابقة!';

export function UploadResults({ uploads = recordingUploads }: { uploads?: RecordingUploads }) {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  // Several uploads can end with wanted plates before the user reads the first ("تفريغ الكل"): each
  // waits its turn.
  const [queue, setQueue] = useState<{ id: string; name: string; plates: RecordedPlate[] }[]>([]);
  const matched = queue[0] ?? null;

  useEffect(
    () =>
      uploads.subscribe((event) => {
        if (event.kind === 'uploadFailed') {
          toast.show(`تعذّر رفع التسجيل: ${event.message} التسجيل محفوظ على الهاتف.`, 'error');
          return;
        }
        void refreshRecordings(queryClient);
        if (event.kind === 'done') {
          toast.show(uploadDoneMessage(event.plates), 'success');
          if (event.matched.length) {
            setQueue((q) => [...q, { id: event.serverId, name: event.displayName, plates: event.matched }]);
            void alerts.wanted();
          }
        } else if (event.kind === 'failed') {
          toast.show(`فشل تفريغ «${event.displayName}». أعد المحاولة من «التسجيلات السابقة».`, 'error');
        } else {
          toast.show(`تفريغ «${event.displayName}» يأخذ وقتاً. تابع حالته في «التسجيلات السابقة».`, 'info');
        }
      }),
    [uploads, toast, queryClient],
  );

  if (!matched) return null;
  const close = () => {
    alerts.stop();
    setQueue((q) => q.slice(1));
  };

  return (
    <Popup
      key={matched.id}
      onClose={close}
      edge={colors.primary}
      header={
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <IconTile name="radar" size={46} />
            <View style={{ flex: 1 }}>
              <AppText variant="title" weight="bold" accessibilityRole="header">
                {MATCHED_TITLE}
              </AppText>
              <AppText variant="label" color="textMuted">
                {`${formatNumber(matched.plates.length)} لوحة مطلوبة في تسجيل «${matched.name}»`}
              </AppText>
            </View>
          </View>
          <Divider />
        </>
      }
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button
            label="كل اللوحات"
            variant="secondary"
            style={{ flex: 1, paddingHorizontal: spacing.sm }}
            onPress={() => {
              close();
              router.push({ pathname: '/recording-plates', params: { id: matched.id, name: matched.name } });
            }}
          />
          <Button label="إغلاق" style={{ flex: 1 }} onPress={close} />
        </View>
      }
    >
      {matched.plates.map((p) => (
        <Card
          key={p.id}
          accessibilityLabel={`لوحة مطلوبة ${formatPlate(p.normalizedPlate)}`}
          style={{ padding: spacing.md, gap: spacing.sm, borderColor: `${colors.primary}66`, backgroundColor: colors.primarySoft, boxShadow: undefined }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <PlateTag plate={formatPlate(p.normalizedPlate)} tone="success" />
            <Badge text="مطلوبة" tone="primary" />
          </View>
          <InfoChips
            items={[
              { icon: 'bank', text: p.bankName },
              { icon: 'clipboard-check-outline', text: p.vehicleTypeInCheckFile && `النوع في الملف: ${p.vehicleTypeInCheckFile}` },
              { icon: 'car', text: p.vehicleType, tone: 'teal' },
              { icon: 'map-marker', text: [p.district, p.street].filter(Boolean).join(' - '), tone: 'neutral' },
              { icon: 'clock-outline', text: formatDateTime(p.recordedAt), tone: 'neutral' },
            ]}
          />
          <MapLinkButton link={p.locationLink} label="عرض موقع الرصد على الخريطة" />
        </Card>
      ))}
    </Popup>
  );
}
