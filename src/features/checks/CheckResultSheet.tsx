// The answer to a check (contract 5), as the first app's popup: a wanted plate in green with the bank and
// what the file says, shaking as it opens; a clean one in grey. Also a plate's details, opened from a table.
import * as Clipboard from 'expo-clipboard';
import { Linking, Pressable, View } from 'react-native';

import { AppText, Badge, Button, Divider, Icon, IconTile, Popup, useToast, type IconName } from '@/components/ui';
import { alerts } from '@/lib/alerts';
import { formatDateTime } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { formatPlate } from '@/lib/plate';
import { useTheme, type Tone } from '@/theme';

import type { PlateResult } from './rules';

export type CheckOutcome = {
  /** Without a bank name (undefined) nothing is said about the bank: the plate comes from the history. */
  plate: Omit<PlateResult, 'bankName' | 'vehicleTypeInCheckFile'> & { bankName?: string | null; vehicleTypeInCheckFile?: string | null };
  district?: string | null;
  street?: string | null;
  recorderName?: string | null;
};

/** What the check file says about a wanted plate: large, each with its icon. */
function FileLine({ icon, tone, label, value }: { icon: IconName; tone: Tone; label: string; value: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <IconTile name={icon} tone={tone} size={32} />
      <AppText variant="label" weight="bold">
        {label}
      </AppText>
      <AppText weight="heavy" color={tone === 'primary' ? 'primary' : 'text'} style={{ flex: 1, textAlign: 'left' }}>
        {value}
      </AppText>
    </View>
  );
}

function Detail({ icon, label, value }: { icon: IconName; label: string; value: string | null | undefined }) {
  const { spacing } = useTheme();
  if (!value?.trim()) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 }}>
      <Icon name={icon} size={16} color="textSubtle" />
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
      <AppText variant="label" weight="bold" style={{ flex: 1, textAlign: 'left' }}>
        {value}
      </AppText>
    </View>
  );
}

/** "عرض الموقع على الخريطة", under a plate that has a place. */
export function MapLinkButton({ link, label }: { link: string | null | undefined; label: string }) {
  if (!link?.trim()) return null;
  return <Button label={label} icon="map-outline" size="sm" variant="secondary" fullWidth onPress={() => void Linking.openURL(link.trim()).catch(() => undefined)} />;
}

export function CheckResultSheet({
  outcome,
  review = false,
  waiting = 0,
  onClose,
}: {
  outcome: CheckOutcome | null;
  /** Opened from a table, not just found: it does not shake. */
  review?: boolean;
  /** Other wanted plates, shown one by one after this. */
  waiting?: number;
  onClose: () => void;
}) {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  if (!outcome) return null;
  const { plate } = outcome;
  const wanted = plate.isMatched;
  const strong = wanted ? colors.primary : colors.textMuted;
  const soft = wanted ? colors.primarySoft : colors.surfaceRaised;
  const shown = formatPlate(plate.normalizedPlate);
  const close = () => {
    alerts.stop();
    onClose();
  };
  const copy = () => {
    tick.selection();
    void Clipboard.setStringAsync(shown).then(() => toast.show('تم نسخ اللوحة.', 'success'));
  };

  return (
    <Popup
      onClose={close}
      shake={wanted && !review}
      edge={wanted ? colors.primary : undefined}
      footer={<Button label={waiting ? `تم التحقق • التالية (${waiting})` : wanted && !review ? 'تم التحقق • إغلاق' : 'حسناً'} accessibilityLabel="تم" variant={wanted ? 'primary' : 'secondary'} onPress={close} fullWidth />}
    >
      <View accessibilityRole="alert" style={{ alignItems: 'center', gap: spacing.sm }}>
        <View style={{ padding: spacing.sm, borderRadius: radius.pill, backgroundColor: soft }}>
          <View style={{ padding: spacing.md, borderRadius: radius.pill, borderWidth: 2, borderColor: strong }}>
            <Icon name={wanted ? 'check-decagram' : 'check-circle-outline'} size={38} color={wanted ? 'primary' : 'textMuted'} />
          </View>
        </View>
        <AppText variant="headline" weight="heavy" align="center" style={{ color: strong }}>
          {!wanted ? 'مركبة غير مطلوبة' : review ? 'لوحة مطابقة' : 'تم رصد لوحة مطابقة!'}
        </AppText>
        <View style={{ alignItems: 'center' }}>
          <Badge text={wanted ? 'مطلوبة' : 'سليمة'} tone={wanted ? 'primary' : 'default'} />
        </View>
        <AppText variant="label" color="textMuted" align="center">
          {review
            ? wanted
              ? 'كانت في ملف التشييك وقت الفحص.'
              : 'لم تكن في ملف التشييك وقت الفحص.'
            : wanted
              ? 'اللوحة موجودة في ملف التشييك النشط.'
              : 'غير موجودة في ملف التشييك النشط.'}
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`نسخ اللوحة ${shown}`}
        onPress={copy}
        style={({ pressed }) => ({
          alignItems: 'center',
          paddingVertical: spacing.md,
          borderRadius: radius.md,
          borderWidth: wanted ? 2 : 1.2,
          borderColor: `${strong}80`,
          backgroundColor: colors.inset,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <AppText variant="caption" color="textMuted">
            رقم اللوحة
          </AppText>
          <Icon name="content-copy" size={14} color="textSubtle" />
        </View>
        <AppText variant="headline" weight="heavy" style={{ letterSpacing: 1.5 }}>
          {shown}
        </AppText>
      </Pressable>
      {wanted && plate.bankName !== undefined ? (
        <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1.2, borderColor: `${colors.primary}66`, backgroundColor: colors.primarySoft }}>
          <FileLine icon="bank" tone="primary" label="البنك / الجهة:" value={plate.bankName?.trim() || 'غير محدد'} />
          {plate.vehicleTypeInCheckFile?.trim() ? (
            <>
              <Divider />
              <FileLine icon="car" tone="teal" label="النوع في ملف التشييك:" value={plate.vehicleTypeInCheckFile.trim()} />
            </>
          ) : null}
        </View>
      ) : null}
      <View style={{ gap: spacing.xs }}>
        <Detail icon="car" label="النوع المشاهد:" value={plate.vehicleType} />
        <Detail icon="city" label="الحي:" value={outcome.district} />
        <Detail icon="road-variant" label="الشارع:" value={outcome.street} />
        <Detail icon="account-outline" label="المسجل:" value={outcome.recorderName} />
        <Detail icon="clock-outline" label="وقت الفحص:" value={formatDateTime(plate.checkedAt)} />
      </View>
      <MapLinkButton link={plate.locationLink} label="عرض موقع الفحص على الخريطة" />
    </Popup>
  );
}
