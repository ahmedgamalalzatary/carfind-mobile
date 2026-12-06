// The answer to a manual check (contract 5): wanted, with the bank and what the file says, or clean.
import { View } from 'react-native';

import { AppText, Button, Card, Field, Icon, PlateTag, Sheet } from '@/components/ui';
import { alerts } from '@/lib/alerts';
import { formatDateTime } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import type { PlateResult } from './rules';

export type CheckOutcome = { plate: PlateResult; district?: string; street?: string };

function Line({ label, value }: { label: string; value: string | null | undefined }) {
  return <Field label={label} value={value?.trim() ? value : '—'} />;
}

export function CheckResultSheet({ outcome, onClose }: { outcome: CheckOutcome | null; onClose: () => void }) {
  const { colors, spacing } = useTheme();
  const close = () => {
    alerts.stop();
    onClose();
  };
  if (!outcome) return null;
  const { plate } = outcome;
  return (
    <Sheet visible title="نتيجة التشييك" onClose={close}>
      <View style={{ gap: spacing.md }}>
        <Card
          tone={plate.isMatched ? 'danger' : 'success'}
          accessibilityRole="alert"
          style={{ alignItems: 'center', backgroundColor: plate.isMatched ? colors.dangerSoft : colors.successSoft }}
        >
          <Icon name={plate.isMatched ? 'alert-octagon' : 'shield-check'} size={48} color={plate.isMatched ? 'danger' : 'success'} />
          <AppText variant="headline" weight="heavy" color={plate.isMatched ? 'danger' : 'success'}>
            {plate.isMatched ? 'مطلوبة' : 'سليمة'}
          </AppText>
          <PlateTag plate={formatPlate(plate.normalizedPlate)} tone={plate.isMatched ? 'danger' : 'success'} size="lg" />
          {plate.isMatched ? null : (
            <AppText color="textMuted" align="center">
              غير موجودة في ملف التشييك النشط.
            </AppText>
          )}
        </Card>
        <View style={{ gap: spacing.sm }}>
          {plate.isMatched ? (
            <>
              <Line label="البنك" value={plate.bankName} />
              <Line label="النوع في ملف التشييك" value={plate.vehicleTypeInCheckFile} />
            </>
          ) : null}
          <Line label="النوع المشاهد" value={plate.vehicleType} />
          <Line label="الحي" value={outcome.district} />
          <Line label="الشارع" value={outcome.street} />
          <Line label="الوقت" value={formatDateTime(plate.checkedAt)} />
        </View>
        <Button label="تم" icon="check" onPress={close} fullWidth />
      </View>
    </Sheet>
  );
}
