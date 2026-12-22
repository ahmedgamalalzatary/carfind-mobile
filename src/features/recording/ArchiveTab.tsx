// "تفريغ اللوحات المسجلة" (contract 6), the first app's table of every transcribed or typed plate, in the
// lower half of the recording page. A wanted plate's row is green. Tapping a row edits it; its place opens
// the map (hold to copy the link). Search and the filter work on the loaded page (the server pages without
// searching).
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { AppText, Badge, Button, Card, CellButton, DataTable, Divider, EmptyState, ErrorState, FilterChips, Icon, IconButton, LoadingState, PaginationBar, SearchBox, useConfirm, useToast, ZoomPill, type TableColumn } from '@/components/ui';
import { ConvertSheet } from '@/features/checks/ConvertSheet';
import type { PlateFilter } from '@/features/checks/rules';
import { useExport } from '@/features/files/ExportSheet';
import { exportFileName, MIME } from '@/lib/files';
import { formatDateTime, formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { archiveDefaultName, clearArchive, convertArchive, deleteArchiveRow, exportArchive, filterArchive, listArchive, type ArchiveRow } from './archive';
import { ArchiveEditSheet } from './ArchiveEditSheet';
import { PLATES_PAGE_SIZE, recordingKeys } from './queries';

export function useArchive(page: number) {
  return useQuery({
    queryKey: [...recordingKeys.all, 'archive', page],
    queryFn: ({ signal }) => listArchive(api(), page, PLATES_PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });
}

const FILTERS: { value: PlateFilter; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'matched', label: 'المطلوبة' },
  { value: 'clean', label: 'السليمة' },
];

const HEIGHT = { normal: 420, tall: 620 };

export function ArchiveTab() {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const startExport = useExport();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PlateFilter>('all');
  const [zoom, setZoom] = useState(100);
  const [tall, setTall] = useState(false);
  const [editing, setEditing] = useState<ArchiveRow | null>(null);
  const [converting, setConverting] = useState(false);
  const archive = useArchive(page);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: recordingKeys.all });

  const copy = (text: string, done: string) => {
    tick.selection();
    void Clipboard.setStringAsync(text).then(() => toast.show(done, 'success'));
  };

  const removeRow = async (row: ArchiveRow) => {
    const yes = await confirm({ title: 'حذف الصف؟', itemName: formatPlate(row.normalizedPlate), message: 'يُحذف هذا الصف من الأرشيف نهائياً.', destructive: true });
    if (!yes) return;
    try {
      await deleteArchiveRow(api(), row.id);
      toast.show('تم حذف الصف.', 'success');
      refresh();
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    }
  };

  const clearAll = async () => {
    const yes = await confirm({
      title: 'مسح أرشيف اللوحات',
      itemName: 'كافة اللوحات المفرّغة',
      message: 'تُحذف كل صفوف الأرشيف نهائياً. التسجيلات نفسها تبقى.',
      confirmLabel: 'تأكيد المسح',
      destructive: true,
    });
    if (!yes) return;
    try {
      await clearArchive(api());
      toast.show('تم مسح الأرشيف.', 'success');
      setPage(1);
      refresh();
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    }
  };

  const exportAll = (then?: 'share') =>
    startExport('جدول الأرشيف', exportFileName('نسخة تسجيل', 'xlsx'), (target, signal) => exportArchive(api(), target, signal), MIME.xlsx, then);

  if (archive.isPending) return <LoadingState label="جارٍ تحميل الأرشيف" />;
  if (archive.isError) return <ErrorState message={archive.error.message} onRetry={() => void archive.refetch()} />;
  const { items } = archive.data;
  const rows = filterArchive(items.items, search, filter);
  const ink = (r: ArchiveRow) => (r.isMatched ? ('primaryText' as const) : undefined);
  const text = (key: string, title: string, width: number, cell: (r: ArchiveRow) => string | null): TableColumn<ArchiveRow> => ({
    key,
    title,
    width,
    cell: (r) => cell(r)?.trim() || '—',
    color: ink,
  });

  const columns: TableColumn<ArchiveRow>[] = [
    { ...text('plate', 'رقم اللوحة', 116, (r) => formatPlate(r.normalizedPlate)), bold: true },
    text('type', 'نوع السيارة', 100, (r) => r.vehicleType),
    text('district', 'الحي', 110, (r) => r.district),
    text('street', 'الشارع', 120, (r) => r.street),
    text('recorder', 'اسم المسجل', 110, (r) => r.recorderName),
    {
      ...text('location', 'الموقع', 64, () => null),
      render: (r, look) =>
        r.locationLink ? (
          <View style={{ alignItems: 'center' }}>
            <CellButton
              look={look}
              icon="map-marker"
              tone="primary"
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
    text('date', 'تاريخ التسجيل', 220, (r) => formatDateTime(r.recordedAt)),
    { ...text('state', 'الحالة', 80, (r) => (r.isMatched ? 'مطلوبة' : 'سليمة')), bold: true, color: (r) => (r.isMatched ? 'primaryText' : 'textMuted') },
    text('notes', 'ملاحظات', 150, (r) => r.notes),
    {
      ...text('actions', 'إجراءات', 124, () => null),
      render: (r, look) => {
        const plate = formatPlate(r.normalizedPlate);
        return (
          <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
            <CellButton look={look} icon="playlist-edit" tone="teal" label={`تعديل ${plate}`} onPress={() => setEditing(r)} />
            <CellButton look={look} icon="content-copy" tone="neutral" label={`نسخ ${plate}`} onPress={() => copy(plate, 'تم نسخ اللوحة.')} />
            <CellButton look={look} icon="trash-can-outline" tone="danger" label={`حذف ${plate}`} onPress={() => void removeRow(r)} />
          </View>
        );
      },
    },
  ];

  return (
    <View style={{ gap: spacing.md }}>
      <SearchBox onSearch={setSearch} placeholder="بحث باللوحة أو الحي أو الشارع أو المسجل" />
      <FilterChips options={FILTERS} value={filter} onChange={setFilter} />
      <Card style={{ padding: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="table-large" color="primary" />
          {/* The count goes under the title when the tools leave no room beside it. */}
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm, rowGap: spacing.xxs }}>
            <AppText weight="bold" accessibilityRole="header">
              جدول البيانات
            </AppText>
            <Badge text={`${formatNumber(items.totalCount)} لوحة`} tone="primary" />
          </View>
          {rows.length * 40 > HEIGHT.normal ? (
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
              setEditing(r);
            }}
            rowLook={(r) => (r.isMatched ? { fill: colors.primarySoft } : undefined)}
            zoom={zoom / 100}
            maxHeight={tall ? HEIGHT.tall : HEIGHT.normal}
          />
        ) : items.items.length ? (
          <EmptyState icon="magnify-close" title="لا توجد نتائج" hint="غيّر البحث أو الفلتر." />
        ) : (
          <EmptyState icon="format-list-checks" title="لا توجد لوحات في الأرشيف بعد" hint="تُحفظ هنا كل لوحة تُدرجها أو تُفرَّغ من تسجيل، حتى بعد حذف التسجيل." />
        )}
        {items.totalPages > 1 ? (
          <AppText variant="caption" color="textMuted">
            البحث والفلتر يعملان على الصفحة المعروضة.
          </AppText>
        ) : null}
        <PaginationBar page={page} totalPages={items.totalPages} totalCount={items.totalCount} itemLabel="لوحة" onChange={setPage} disabled={archive.isFetching} />
        {items.totalCount ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Button label="مسح الكل" accessibilityLabel="مسح الأرشيف" icon="trash-can-outline" size="sm" variant="dangerOutline" onPress={() => void clearAll()} style={{ flex: 1, minHeight: 44 }} />
            <IconButton icon="folder-move-outline" label="تحويل إلى ملف بيانات" tone="info" onPress={() => setConverting(true)} />
            <IconButton icon="download-outline" label="تنزيل الأرشيف" tone="primary" onPress={() => exportAll()} />
            <IconButton icon="share-variant" label="مشاركة الأرشيف" onPress={() => exportAll('share')} />
          </View>
        ) : null}
      </Card>
      <ArchiveEditSheet row={editing} onClose={() => setEditing(null)} onSaved={refresh} />
      <ConvertSheet
        visible={converting}
        onClose={() => setConverting(false)}
        about="تُضاف كل صفوف الأرشيف التي لم تُحوَّل من قبل إلى ملف جديد أو ملف موجود، ليبحث فيها الفرز."
        defaultName={archiveDefaultName}
        convert={(target) => convertArchive(api(), target)}
      />
    </View>
  );
}
