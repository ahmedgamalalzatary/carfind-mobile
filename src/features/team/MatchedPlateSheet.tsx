// One matched plate (contract 11), the first app's sheet: the plate with its copy, who found it, where, when and
// the notes, and the place on the map. A copy is confirmed on its own button: a message would be behind the sheet.
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { AppText, Button, Icon, Sheet, type IconName } from '@/components/ui';
import { locationUrl } from '@/features/sorting/results';
import { formatDateTime } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { placeText, SOURCE_LABELS, type MatchedPlateRow, type PlateSource } from './rules';

export const SOURCE_LOOK: Record<PlateSource, { icon: IconName; tone: 'teal' | 'warning' }> = {
  LiveCheck: { icon: 'radar', tone: 'teal' },
  Archive: { icon: 'microphone', tone: 'warning' },
};

export function MatchedPlateSheet({ row: r, onClose }: { row: MatchedPlateRow; onClose: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const [copied, setCopied] = useState<'plate' | 'all' | null>(null);
  const plate = formatPlate(r.normalizedPlate);
  const place = placeText(r);
  const link = locationUrl(r.locationLink);
  const look = SOURCE_LOOK[r.source];
  const recorder = r.recorderName?.trim() && r.recorderName !== r.userFullName ? `المسجّل: ${r.recorderName}` : null;

  const copy = (what: 'plate' | 'all', text: string) => {
    tick.selection();
    void Clipboard.setStringAsync(text).then(() => setCopied(what));
  };
  const everything = [plate, r.vehicleType, place, r.userFullName, recorder, formatDateTime(r.recordedAt), r.notes, link].filter((v) => v?.trim()).join('\n');

  return (
    <Sheet visible title="تفاصيل اللوحة المطابقة" subtitle={SOURCE_LABELS[r.source] ?? r.source} icon={look?.icon} iconTone={look?.tone} onClose={onClose}>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
          padding: spacing.lg,
          borderRadius: radius.lg,
          borderWidth: 1.5,
          borderColor: `${colors.primary}59`,
          backgroundColor: colors.inset,
        }}
      >
        <View>
          <AppText variant="headline" weight="heavy" color="primary">
            {plate}
          </AppText>
          {formatPlate(r.rawPlate) !== plate ? (
            <AppText variant="caption" color="textMuted">
              {`كما سُمعت: ${r.rawPlate}`}
            </AppText>
          ) : null}
        </View>
        <Button label={copied === 'plate' ? 'تم النسخ' : 'نسخ اللوحة'} icon={copied === 'plate' ? 'check' : 'content-copy'} size="sm" variant="secondary" onPress={() => copy('plate', plate)} />
      </View>
      <Fact icon="account" label="الباحث" value={r.userFullName} note={recorder} />
      <Fact icon="car" label="نوع المركبة" value={r.vehicleType} />
      <Fact icon="map-marker-outline" label="الحي والشارع" value={place} />
      <Fact icon="clock-outline" label="تاريخ وتوقيت الرصد" value={formatDateTime(r.recordedAt)} />
      <Fact icon="text" label="ملاحظات" value={r.notes} />
      {link ? <Button label="فتح الموقع على خرائط Google" icon="map" variant="teal" onPress={() => void Linking.openURL(link).catch(() => undefined)} fullWidth /> : null}
      <Button
        label={copied === 'all' ? 'تم النسخ' : 'نسخ كل البيانات'}
        accessibilityLabel="نسخ كل البيانات"
        icon={copied === 'all' ? 'check' : 'content-copy'}
        variant="secondary"
        onPress={() => copy('all', everything)}
        fullWidth
      />
    </Sheet>
  );
}

/** One fact in its own box; nothing when it is not known. */
function Fact({ icon, label, value, note }: { icon: IconName; label: string; value: string | null; note?: string | null }) {
  const { colors, radius, spacing } = useTheme();
  if (!value?.trim()) return null;
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inset }}>
      <Icon name={icon} size={22} color="primary" />
      <View style={{ flex: 1 }}>
        <AppText variant="caption" color="textMuted">
          {label}
        </AppText>
        <AppText variant="label" weight="bold">
          {value}
        </AppText>
        {note ? (
          <AppText variant="caption" color="textMuted">
            {note}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}
