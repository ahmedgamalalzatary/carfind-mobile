// "جدول التشييك" (contract 5), the first app's live table: every plate checked, by voice or by hand, the newest
// first, with those of the running session arriving on top. A wanted plate's row is green, one corrected by
// voice is amber. A row opens the plate's details; the plate itself copies.
import * as Clipboard from 'expo-clipboard';
import { useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { ActionBar, AppText, Badge, Button, Card, CellButton, DataTable, Divider, EmptyState, ErrorState, Icon, IconButton, LoadingState, useToast, ZoomPill, type TableColumn } from '@/components/ui';
import { usePlateLog } from '@/features/checks/queries';
import { filterPlates } from '@/features/checks/rules';
import { useCheckActions } from '@/features/checks/useCheckActions';
import { formatDateTime, formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { mergePlates, type LiveRow } from './rules';
import { useLiveStore } from './store';

const HEIGHT = { normal: 320, tall: 560 };
const ROW = 40;

type NumberedRow = LiveRow & { no: number };

type Props = {
  search: string;
  /** All plates on the server and the phone, not only the ones loaded. */
  total: number;
  onOpen: (row: LiveRow) => void;
  onEdit: (row: LiveRow) => void;
  onConvert: () => void;
};

export function LivePlates({ search, total, onOpen, onEdit, onConvert }: Props) {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const { removeRow, removeAll, exportAll } = useCheckActions();
  const log = usePlateLog();
  const plates = useLiveStore((s) => s.plates);
  const status = useLiveStore((s) => s.status);
  const session = useLiveStore((s) => s.session);
  const [zoom, setZoom] = useState(100);
  const [tall, setTall] = useState(false);
  const running = status !== 'idle';

  const all = useMemo(() => {
    const pages = log.data?.pages ?? [];
    // A plate added while pages load moves the others down a page: each counts once.
    const known = new Map(pages.flatMap((p) => p.items).map((r) => [r.id, r]));
    return mergePlates(plates, [...known.values()], pages[0]?.askedAt ?? null);
  }, [log.data, plates]);
  const rows = useMemo(() => filterPlates(all, search, 'all').map((r, i): NumberedRow => ({ ...r, no: i + 1 })), [all, search]);

  const copy = (text: string, done: string) => {
    tick.selection();
    void Clipboard.setStringAsync(text).then(() => toast.show(done, 'success'));
  };
  /** The server refuses changes to a session that still records. */
  const unlessRunning = (row: LiveRow, act: () => void) => {
    if (running && row.sessionId && row.sessionId === session?.id) toast.show('أنهِ الجلسة أولاً لتعديل لوحاتها أو حذفها.', 'warning');
    else act();
  };

  if (!all.length) {
    return (
      <Card>
        {running ? (
          <EmptyState icon="microphone" title="الميكروفون يستمع. انطق لوحات السيارات الآن" hint="ثلاثة حروف وأربعة أرقام بصوت واضح، وتظهر كل لوحة هنا لحظة نطقها." />
        ) : log.isPending ? (
          <LoadingState label="جارٍ تحميل لوحات التشييك" />
        ) : log.isError ? (
          <ErrorState message={log.error.message} onRetry={() => void log.refetch()} />
        ) : (
          <EmptyState icon="microphone-outline" title="لا توجد لوحات بعد" hint="ابدأ جلسة رصد مباشر، أو افحص لوحة يدوياً." />
        )}
      </Card>
    );
  }

  const ink = (r: LiveRow) => (r.isMatched ? ('primaryText' as const) : undefined);
  const text = (key: string, title: string, width: number, cell: (r: NumberedRow) => string | null): TableColumn<NumberedRow> => ({
    key,
    title,
    width,
    cell: (r) => cell(r)?.trim() || '—',
    color: ink,
  });

  const columns: TableColumn<NumberedRow>[] = [
    { ...text('no', '#', 44, (r) => String(r.no)), color: (r) => (r.isMatched ? 'primaryText' : 'textSubtle') },
    {
      ...text('plate', 'اللوحة', 130, () => null),
      render: (r, look) => {
        const plate = formatPlate(r.normalizedPlate);
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`نسخ ${plate}`}
            onPress={() => copy(plate, 'تم نسخ اللوحة.')}
            style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, opacity: pressed ? 0.6 : 1 })}
          >
            <AppText weight="bold" numberOfLines={1} style={{ fontSize: look.fontSize * 1.05, lineHeight: look.fontSize * 1.6, color: look.colors[ink(r) ?? 'text'] }}>
              {plate}
            </AppText>
            <Icon name="content-copy" size={Math.round(12 * look.zoom)} color="textSubtle" palette={look.colors} />
          </Pressable>
        );
      },
    },
    text('type', 'النوع', 90, (r) => r.vehicleType),
    text('district', 'الحي', 100, (r) => r.district),
    text('street', 'الشارع', 120, (r) => r.street),
    text('recorder', 'المسجل', 100, (r) => r.recorderName),
    {
      ...text('gps', 'GPS', 52, () => null),
      render: (r, look) =>
        r.locationLink ? (
          <View style={{ alignItems: 'center' }}>
            <CellButton
              look={look}
              icon="map-marker"
              tone="info"
              label={`موقع ${formatPlate(r.normalizedPlate)}`}
              onPress={() => void Linking.openURL(r.locationLink!).catch(() => undefined)}
              onLongPress={() => copy(r.locationLink!, 'تم نسخ رابط الموقع.')}
            />
          </View>
        ) : (
          <AppText align="center" color="textSubtle">
            —
          </AppText>
        ),
    },
    { ...text('state', 'الحالة', 84, (r) => (r.isMatched ? 'مطلوبة' : 'سليمة')), bold: true, color: (r) => (r.isMatched ? 'primaryText' : 'textMuted') },
    text('date', 'التاريخ والوقت', 220, (r) => formatDateTime(r.checkedAt)),
    {
      ...text('actions', 'إجراءات', 90, () => null),
      render: (r, look) => {
        const plate = formatPlate(r.normalizedPlate);
        return (
          <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
            <CellButton look={look} icon="playlist-edit" tone="teal" label={`تعديل ${plate}`} onPress={() => unlessRunning(r, () => onEdit(r))} />
            <CellButton look={look} icon="trash-can-outline" tone="danger" label={`حذف ${plate}`} onPress={() => unlessRunning(r, () => void removeRow(r))} />
          </View>
        );
      },
    },
  ];

  return (
    <Card style={{ padding: spacing.md }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
        <Icon name="table-large" color="primary" />
        <AppText weight="bold" accessibilityRole="header">
          جدول التشييك
        </AppText>
        <View style={{ flexGrow: 1 }}>
          <Badge text={`${formatNumber(search ? rows.length : total)} لوحة`} tone="primary" />
        </View>
        {rows.length * ROW > HEIGHT.normal ? (
          <IconButton
            icon={tall ? 'unfold-less-horizontal' : 'unfold-more-horizontal'}
            label={tall ? 'تقصير الجدول' : 'إطالة الجدول'}
            onPress={() => {
              tick.selection();
              setTall((v) => !v);
            }}
          />
        ) : null}
        <ZoomPill zoom={zoom} onZoom={setZoom} />
      </View>
      <Divider />
      {rows.length ? (
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => String(r.id)}
          rowLabel={(r) => `صف ${formatPlate(r.normalizedPlate)}`}
          onRowPress={(r) => {
            tick.selection();
            onOpen(r);
          }}
          rowLook={(r) => (r.isMatched ? { fill: colors.primarySoft } : r.edited ? { fill: colors.warningSoft } : undefined)}
          zoom={zoom / 100}
          maxHeight={tall ? HEIGHT.tall : HEIGHT.normal}
        />
      ) : (
        <EmptyState icon="magnify-close" title={`لا توجد لوحات تطابق «${search}»`} hint={log.hasNextPage ? 'حمّل اللوحات الأقدم للبحث فيها.' : 'تأكد من حروف اللوحة أو أرقامها.'} />
      )}
      {log.hasNextPage ? (
        <Button
          label={`عرض لوحات أقدم (${formatNumber(all.length)} من ${formatNumber(total)})`}
          accessibilityLabel="عرض لوحات أقدم"
          icon="history"
          size="sm"
          variant="ghost"
          loading={log.isFetchingNextPage}
          onPress={() => void log.fetchNextPage()}
        />
      ) : null}
      <ActionBar
        actions={[
          { label: 'إضافة لملف', accessibilityLabel: 'تحويل إلى ملف بيانات', icon: 'cloud-upload', tone: 'teal', onPress: onConvert },
          { label: 'تنزيل', accessibilityLabel: 'تنزيل لوحات التشييك', icon: 'download-outline', tone: 'info', onPress: () => exportAll() },
          { label: 'مشاركة', accessibilityLabel: 'مشاركة لوحات التشييك', icon: 'share-variant', onPress: () => exportAll('share') },
          { label: 'مسح الكل', icon: 'delete-sweep-outline', tone: 'danger', disabled: running, onPress: () => void removeAll() },
        ]}
      />
    </Card>
  );
}
