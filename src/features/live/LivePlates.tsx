// The plates of the live session (contract 5): cards or a table, search, copy, map, clear, export.
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { api } from '@/api';
import { ActionBar, AppText, Badge, Card, Choices, DetailsBox, Field, InfoChips, ListHeading, PlateTag, SearchBox, useConfirm, useToast } from '@/components/ui';
import { exportSession } from '@/features/checks/api';
import { matchesPlate } from '@/features/checks/rules';
import { useExport } from '@/features/files/ExportSheet';
import { exportFileName, MIME } from '@/lib/files';
import { formatDateTime, formatNumber } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import type { LivePlate } from './rules';
import { useLiveStore } from './store';

type View_ = 'cards' | 'table';

export function LivePlates() {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const startExport = useExport();
  const plates = useLiveStore((s) => s.plates);
  const session = useLiveStore((s) => s.session);
  const status = useLiveStore((s) => s.status);
  const clearPlates = useLiveStore((s) => s.clearPlates);
  const [view, setView] = useState<View_>('cards');
  const [search, setSearch] = useState('');

  if (!plates.length && !session) return null;
  const shown = plates.filter((p) => matchesPlate(p.normalizedPlate, search));
  const wanted = plates.filter((p) => p.isMatched).length;

  const copy = async (text: string, done: string) => {
    await Clipboard.setStringAsync(text);
    toast.show(done, 'success');
  };

  const clear = () => {
    void confirm({
      title: 'تفريغ شاشة الرصد؟',
      message: 'تختفي اللوحات من هذه الشاشة فقط، وتبقى في سجل التشييك.',
      confirmLabel: 'تفريغ',
    }).then((yes) => yes && clearPlates());
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <ListHeading title={`اللوحات (${formatNumber(plates.length)})`} trailing={wanted ? <Badge text={`${formatNumber(wanted)} مطلوبة`} tone="danger" icon="alert-octagon" /> : null} />
      <Choices<View_>
        role="tab"
        options={[
          ['cards', 'بطاقات', 'view-agenda-outline'],
          ['table', 'جدول', 'table-large'],
        ]}
        value={view}
        onChange={setView}
      />
      <ActionBar
        actions={[
          session && {
            label: 'تصدير Excel',
            icon: 'microsoft-excel',
            onPress: () =>
              startExport(`تصدير «${session.displayName}»`, exportFileName(session.displayName, 'xlsx'), (target, signal) => exportSession(api(), session.id, target, signal), MIME.xlsx),
          },
          status === 'idle' && plates.length > 0 && { label: 'تفريغ الشاشة', accessibilityLabel: 'تفريغ شاشة الرصد', icon: 'broom', tone: 'warning', onPress: clear },
        ]}
      />
      <SearchBox onSearch={setSearch} placeholder="بحث بحروف أو أرقام اللوحة" />

      {view === 'cards' ? (
        shown.map((p) => <LivePlateCard key={p.id} plate={p} onCopy={copy} />)
      ) : (
        <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.sm, backgroundColor: colors.surfaceRaised }}>
            {['اللوحة', 'الحالة', 'النوع', 'الوقت'].map((h) => (
              <AppText key={h} variant="label" weight="bold" color="textMuted" style={{ flex: 1 }}>
                {h}
              </AppText>
            ))}
          </View>
          {shown.map((p, n) => (
            <View
              key={p.id}
              accessibilityLabel={`صف ${formatPlate(p.normalizedPlate)}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                padding: spacing.sm,
                borderTopWidth: 1,
                borderTopColor: colors.border,
                backgroundColor: p.isMatched ? colors.dangerSoft : n % 2 ? colors.inset : undefined,
              }}
            >
              <AppText weight="bold" style={{ flex: 1 }}>
                {formatPlate(p.normalizedPlate)}
              </AppText>
              <AppText color={p.isMatched ? 'danger' : 'success'} style={{ flex: 1 }}>
                {p.isMatched ? 'مطلوبة' : 'سليمة'}
              </AppText>
              <AppText style={{ flex: 1 }}>{p.vehicleType ?? '—'}</AppText>
              <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
                {formatDateTime(p.checkedAt).split(' - ')[1] ?? ''}
              </AppText>
            </View>
          ))}
        </Card>
      )}
      {plates.length && !shown.length ? <AppText color="textMuted">لا توجد لوحات مطابقة للبحث.</AppText> : null}
    </View>
  );
}

function LivePlateCard({ plate, onCopy }: { plate: LivePlate; onCopy: (text: string, done: string) => Promise<void> }) {
  const { spacing } = useTheme();
  const text = formatPlate(plate.normalizedPlate);
  return (
    <Card tone={plate.isMatched ? 'danger' : 'default'} accessibilityLabel={`لوحة ${text}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <PlateTag plate={text} tone={plate.isMatched ? 'danger' : 'default'} size={plate.isMatched ? 'lg' : 'md'} />
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          {plate.edited ? <Badge text="مُعدّلة" tone="warning" /> : null}
          <Badge text={plate.isMatched ? 'مطلوبة' : 'سليمة'} tone={plate.isMatched ? 'danger' : 'success'} icon={plate.isMatched ? 'alert-octagon' : 'shield-check'} />
        </View>
      </View>
      {plate.isMatched && (plate.bankName || plate.vehicleTypeInCheckFile) ? (
        <DetailsBox>
          <Field label="البنك" value={plate.bankName} />
          <Field label="النوع في ملف التشييك" value={plate.vehicleTypeInCheckFile} />
        </DetailsBox>
      ) : null}
      <InfoChips
        items={[
          { icon: 'car-outline', text: plate.vehicleType ? `النوع المشاهد: ${plate.vehicleType}` : null, tone: 'info' },
          { icon: 'clock-outline', text: formatDateTime(plate.checkedAt), tone: 'neutral' },
        ]}
      />
      <ActionBar
        actions={[
          { label: 'نسخ اللوحة', icon: 'content-copy', onPress: () => void onCopy(text, 'تم نسخ اللوحة.') },
          plate.locationLink ? { label: 'الموقع', icon: 'map-marker-outline', tone: 'teal', onPress: () => void Linking.openURL(plate.locationLink!) } : null,
          plate.locationLink ? { label: 'نسخ الموقع', icon: 'link-variant', tone: 'info', onPress: () => void onCopy(plate.locationLink!, 'تم نسخ رابط الموقع.') } : null,
        ]}
      />
    </Card>
  );
}
