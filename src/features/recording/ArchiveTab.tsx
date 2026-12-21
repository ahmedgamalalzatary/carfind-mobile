// "تفريغ اللوحات المسجلة" (contract 6): a table of every transcribed plate. Search and the filter work
// on the loaded page (the server pages without searching). Tap a row to copy, open, edit or delete it.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { ActionBar, AppText, Button, DataTable, EmptyState, ErrorState, FilterChips, LoadingState, PaginationBar, SearchBox, SectionHeader, Sheet, ThemedRefreshControl, useConfirm, useToast, type TableColumn } from '@/components/ui';
import type { PlateFilter } from '@/features/checks/rules';
import { ConvertSheet } from '@/features/checks/ConvertSheet';
import { useExport } from '@/features/files/ExportSheet';
import { exportFileName, MIME } from '@/lib/files';
import { formatDateTime, formatNumber } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { archiveDefaultName, clearArchive, convertArchive, deleteArchiveRow, exportArchive, filterArchive, listArchive, type ArchiveRow } from './archive';
import { ArchiveEditSheet } from './ArchiveEditSheet';
import { QuickAddSheet } from './QuickAddSheet';
import { PLATES_PAGE_SIZE, recordingKeys } from './queries';

export const archiveKeys = { page: (page: number) => [...recordingKeys.all, 'archive', page] as const };

const FILTERS: { value: PlateFilter; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'matched', label: 'المطلوبة' },
  { value: 'clean', label: 'السليمة' },
];

const COLUMNS: TableColumn<ArchiveRow>[] = [
  { key: 'plate', title: 'اللوحة', width: 110, bold: true, cell: (r) => formatPlate(r.normalizedPlate) },
  { key: 'state', title: 'الحالة', width: 70, bold: true, cell: (r) => (r.isMatched ? 'مطلوبة' : 'سليمة'), color: (r) => (r.isMatched ? 'danger' : 'success') },
  { key: 'type', title: 'النوع', width: 90, cell: (r) => r.vehicleType ?? '—' },
  { key: 'recorder', title: 'المسجل', width: 90, cell: (r) => r.recorderName ?? '—' },
  { key: 'district', title: 'الحي', width: 100, cell: (r) => r.district ?? '—' },
  { key: 'street', title: 'الشارع', width: 110, cell: (r) => r.street ?? '—' },
  { key: 'notes', title: 'ملاحظات', width: 120, cell: (r) => r.notes ?? '—' },
  { key: 'location', title: 'الموقع', width: 60, cell: (r) => (r.locationLink ? 'نعم' : '—') },
  { key: 'date', title: 'التاريخ', width: 140, cell: (r) => formatDateTime(r.recordedAt) },
];

export function ArchiveTab() {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const startExport = useExport();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PlateFilter>('all');
  const [picked, setPicked] = useState<ArchiveRow | null>(null);
  const [editing, setEditing] = useState<ArchiveRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [converting, setConverting] = useState(false);
  const archive = useQuery({
    queryKey: archiveKeys.page(page),
    queryFn: ({ signal }) => listArchive(api(), page, PLATES_PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: recordingKeys.all });

  const copy = async (text: string, done: string) => {
    await Clipboard.setStringAsync(text);
    toast.show(done, 'success');
  };

  const removeRow = (row: ArchiveRow) => {
    setPicked(null);
    void confirm({ title: 'حذف الصف؟', message: 'يُحذف هذا الصف من الأرشيف نهائياً.', confirmLabel: 'حذف', destructive: true }).then(async (yes) => {
      if (!yes) return;
      try {
        await deleteArchiveRow(api(), row.id);
        toast.show('تم حذف الصف.', 'success');
        refresh();
      } catch (error) {
        toast.show(toApiError(error).message, 'error');
      }
    });
  };

  const clearAll = () =>
    void confirm({
      title: 'مسح الأرشيف كله؟',
      message: 'تُحذف كل صفوف الأرشيف نهائياً. التسجيلات نفسها تبقى.',
      confirmLabel: 'مسح الكل',
      destructive: true,
    }).then(async (yes) => {
      if (!yes) return;
      try {
        await clearArchive(api());
        toast.show('تم مسح الأرشيف.', 'success');
        setPage(1);
        refresh();
      } catch (error) {
        toast.show(toApiError(error).message, 'error');
      }
    });

  if (archive.isPending) return <LoadingState />;
  if (archive.isError) return <ErrorState message={archive.error.message} onRetry={() => void archive.refetch()} />;
  const { title, items } = archive.data;
  const rows = filterArchive(items.items, search, filter);

  return (
    <ScrollView
      refreshControl={<ThemedRefreshControl refreshing={archive.isRefetching} onRefresh={() => void archive.refetch()} />}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
    >
      <SectionHeader title={title} subtitle={`${formatNumber(items.totalCount)} لوحة في الأرشيف`} icon="table-large" />
      <ActionBar
        actions={[
          { label: 'إضافة لوحة', icon: 'plus-circle-outline', onPress: () => setAdding(true) },
          {
            label: 'تصدير Excel',
            icon: 'microsoft-excel',
            disabled: !items.totalCount,
            onPress: () => startExport('تصدير الأرشيف', exportFileName('نسخة تسجيل', 'xlsx'), (target, signal) => exportArchive(api(), target, signal), MIME.xlsx),
          },
          {
            label: 'لملف بيانات',
            accessibilityLabel: 'تحويل إلى ملف بيانات',
            icon: 'database-arrow-right-outline',
            tone: 'info',
            disabled: !items.totalCount,
            onPress: () => setConverting(true),
          },
          { label: 'مسح الكل', icon: 'delete-sweep-outline', tone: 'danger', disabled: !items.totalCount, onPress: clearAll },
        ]}
      />
      <SearchBox onSearch={setSearch} placeholder="بحث باللوحة أو الحي أو الشارع أو المسجل أو الملاحظات" />
      <FilterChips options={FILTERS} value={filter} onChange={setFilter} />
      {items.totalPages > 1 ? (
        <AppText variant="caption" color="textMuted">
          البحث والفلتر يعملان على الصفحة المعروضة.
        </AppText>
      ) : null}

      {rows.length ? (
        <DataTable
          columns={COLUMNS}
          rows={rows}
          rowKey={(r) => String(r.id)}
          rowLabel={(r) => `صف ${formatPlate(r.normalizedPlate)}`}
          onRowPress={setPicked}
          rowLook={(r) => (r.isMatched ? { fill: colors.dangerSoft } : undefined)}
        />
      ) : items.items.length ? (
        <EmptyState title="لا توجد نتائج" hint="غيّر البحث أو الفلتر." />
      ) : (
        <EmptyState title="الأرشيف فارغ" hint="كل لوحة تُفرَّغ من تسجيل تُحفظ هنا، حتى بعد حذف التسجيل." />
      )}

      <PaginationBar page={page} totalPages={items.totalPages} totalCount={items.totalCount} onChange={setPage} disabled={archive.isFetching} />

      <Sheet visible={picked !== null} title={picked ? formatPlate(picked.normalizedPlate) : ''} icon="car-outline" iconTone={picked?.isMatched ? 'danger' : 'primary'} onClose={() => setPicked(null)}>
        {picked ? (
          <View style={{ gap: spacing.sm }}>
            <Button label="نسخ اللوحة" icon="content-copy" variant="secondary" onPress={() => void copy(formatPlate(picked.normalizedPlate), 'تم نسخ اللوحة.')} fullWidth />
            {picked.locationLink ? (
              <>
                <Button label="فتح الموقع" icon="map-marker-outline" variant="secondary" onPress={() => void Linking.openURL(picked.locationLink!)} fullWidth />
                <Button label="نسخ الموقع" icon="link-variant" variant="secondary" onPress={() => void copy(picked.locationLink!, 'تم نسخ رابط الموقع.')} fullWidth />
              </>
            ) : null}
            <Button
              label="تعديل"
              icon="pencil-outline"
              onPress={() => {
                setEditing(picked);
                setPicked(null);
              }}
              fullWidth
            />
            <Button label="حذف" icon="trash-can-outline" variant="danger" onPress={() => removeRow(picked)} fullWidth />
          </View>
        ) : null}
      </Sheet>
      <ArchiveEditSheet row={editing} onClose={() => setEditing(null)} onSaved={refresh} />
      <QuickAddSheet visible={adding} onClose={() => setAdding(false)} onAdded={refresh} />
      <ConvertSheet
        visible={converting}
        onClose={() => setConverting(false)}
        about="تُضاف كل صفوف الأرشيف التي لم تُحوَّل من قبل، ليبحث فيها الفرز."
        defaultName={archiveDefaultName}
        convert={(target) => convertArchive(api(), target)}
      />
    </ScrollView>
  );
}
