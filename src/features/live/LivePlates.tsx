// The plates of the live session (contract 5): cards or a table, search, copy, map, clear, export.
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { api } from '@/api';
import { AppText, Badge, Button, Card, SearchBox, useConfirm, useToast } from '@/components/ui';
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
  const { colors, radius, spacing } = useTheme();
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

  const views = [
    ['cards', 'بطاقات'],
    ['table', 'جدول'],
  ] as const;

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="title" weight="bold">
          {`اللوحات (${formatNumber(plates.length)})`}
        </AppText>
        {wanted ? <Badge text={`${formatNumber(wanted)} مطلوبة`} tone="danger" /> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: spacing.xs }}>
          {views.map(([value, label]) => (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected: view === value }}
              onPress={() => setView(value)}
              style={{
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
                borderRadius: radius.pill,
                borderWidth: 1,
                borderColor: view === value ? colors.primary : colors.border,
                backgroundColor: view === value ? colors.primarySoft : colors.surface,
              }}
            >
              <AppText variant="label" color={view === value ? 'primary' : 'textMuted'}>
                {label}
              </AppText>
            </Pressable>
          ))}
        </View>
        {session ? (
          <Button
            label="تصدير Excel"
            size="sm"
            variant="secondary"
            onPress={() =>
              startExport(`تصدير «${session.displayName}»`, exportFileName(session.displayName, 'xlsx'), (target, signal) =>
                exportSession(api(), session.id, target, signal),
              MIME.xlsx)
            }
          />
        ) : null}
        {status === 'idle' && plates.length ? <Button label="تفريغ شاشة الرصد" size="sm" variant="ghost" onPress={clear} /> : null}
      </View>
      <SearchBox onSearch={setSearch} placeholder="بحث بحروف أو أرقام اللوحة" />

      {view === 'cards' ? (
        shown.map((p) => <LivePlateCard key={p.id} plate={p} onCopy={copy} />)
      ) : (
        <Card>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {['اللوحة', 'الحالة', 'النوع', 'الوقت'].map((h) => (
              <AppText key={h} variant="label" color="textMuted" style={{ flex: 1 }}>
                {h}
              </AppText>
            ))}
          </View>
          {shown.map((p) => (
            <View
              key={p.id}
              accessibilityLabel={`صف ${formatPlate(p.normalizedPlate)}`}
              style={{ flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border }}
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
        <AppText variant={plate.isMatched ? 'headline' : 'title'} weight="bold" color={plate.isMatched ? 'danger' : 'text'}>
          {text}
        </AppText>
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          {plate.edited ? <Badge text="مُعدّلة" tone="warning" /> : null}
          <Badge text={plate.isMatched ? 'مطلوبة' : 'سليمة'} tone={plate.isMatched ? 'danger' : 'success'} />
        </View>
      </View>
      {plate.isMatched ? (
        <>
          {plate.bankName ? <AppText weight="bold">{`البنك: ${plate.bankName}`}</AppText> : null}
          {plate.vehicleTypeInCheckFile ? <AppText>{`النوع في ملف التشييك: ${plate.vehicleTypeInCheckFile}`}</AppText> : null}
        </>
      ) : null}
      {plate.vehicleType ? <AppText>{`النوع المشاهد: ${plate.vehicleType}`}</AppText> : null}
      <AppText variant="caption" color="textMuted">
        {formatDateTime(plate.checkedAt)}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Button label="نسخ اللوحة" size="sm" variant="ghost" onPress={() => void onCopy(text, 'تم نسخ اللوحة.')} />
        {plate.locationLink ? (
          <>
            <Button label="الموقع" size="sm" variant="ghost" onPress={() => void Linking.openURL(plate.locationLink!)} />
            <Button label="نسخ الموقع" size="sm" variant="ghost" onPress={() => void onCopy(plate.locationLink!, 'تم نسخ رابط الموقع.')} />
          </>
        ) : null}
      </View>
    </Card>
  );
}
