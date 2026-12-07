// What happens to an upload after the user moved on (contract 6): a toast when the transcription is
// done or failed, and a popup with the wanted plates. Mounted once for the whole signed-in area.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { AppText, Button, Card, PlateTag, Sheet, useToast } from '@/components/ui';
import { alerts } from '@/lib/alerts';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { recordingUploads, type RecordingUploads } from './pending';
import { refreshRecordings } from './queries';
import { uploadDoneMessage, type RecordedPlate } from './rules';

export const MATCHED_TITLE = 'تم رصد لوحات مطابقة!';

export function UploadResults({ uploads = recordingUploads }: { uploads?: RecordingUploads }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  // Several uploads can end with wanted plates before the user reads the first ("تفريغ الكل"): each
  // waits its turn.
  const [queue, setQueue] = useState<{ name: string; plates: RecordedPlate[] }[]>([]);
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
            setQueue((q) => [...q, { name: event.displayName, plates: event.matched }]);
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

  const close = () => {
    alerts.stop();
    setQueue((q) => q.slice(1));
  };

  return (
    <Sheet visible={matched !== null} title={MATCHED_TITLE} icon="alert-octagon" iconTone="danger" onClose={close}>
      {matched ? (
        <View style={{ gap: spacing.sm }}>
          <AppText color="textMuted">{`في تسجيل «${matched.name}»`}</AppText>
          {matched.plates.map((p) => (
            <Card key={p.id} tone="danger" accessibilityLabel={`لوحة مطلوبة ${formatPlate(p.normalizedPlate)}`}>
              <PlateTag plate={formatPlate(p.normalizedPlate)} tone="danger" />
              {p.bankName ? <AppText weight="bold">{`البنك: ${p.bankName}`}</AppText> : null}
              {p.vehicleTypeInCheckFile ? <AppText color="textMuted">{`النوع في ملف التشييك: ${p.vehicleTypeInCheckFile}`}</AppText> : null}
              {[p.district, p.street].filter(Boolean).length ? (
                <AppText color="textMuted">{[p.district, p.street].filter(Boolean).join(' - ')}</AppText>
              ) : null}
            </Card>
          ))}
          <Button label="تم" icon="check" onPress={close} fullWidth />
        </View>
      ) : null}
    </Sheet>
  );
}
