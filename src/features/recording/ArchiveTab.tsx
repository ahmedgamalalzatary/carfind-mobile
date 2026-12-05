// "تفريغ اللوحات المسجلة" (contract 6): a table of every transcribed plate. Search and the filter work
// on the loaded page (the server pages without searching). Tap a row to copy, open, edit or delete it.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  PaginationBar,
  SearchBox,
  Sheet,
  ThemedRefreshControl,
  useConfirm,
  useToast,
} from '@/components/ui';
import type { PlateFilter } from '@/features/checks/rules';
import { ConvertSheet } from '@/features/checks/ConvertSheet';
import { useExport } from '@/features/files/ExportSheet';
import { exportFileName, MIME } from '@/lib/files';
import { formatDateTime } from '@/lib/format';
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

const COLUMNS: { title: string; width: number; value: (r: ArchiveRow) => string }[] = [
  { title: 'اللوحة', width: 110, value: (r) => formatPlate(r.normalizedPlate) },
  { title: 'الحالة', width: 70, value: (r) => (r.isMatched ? 'مطلوبة' : 'سليمة') },
  { title: 'النوع', width: 90, value: (r) => r.vehicleType ?? '—' },
  { title: 'المسجل', width: 90, value: (r) => r.recorderName ?? '—' },
  { title: 'الحي', width: 100, value: (r) => r.district ?? '—' },
  { title: 'الشارع', width: 110, value: (r) => r.street ?? '—' },
  { title: 'ملاحظات', width: 120, value: (r) => r.notes ?? '—' },
  { title: 'الموقع', width: 60, value: (r) => (r.locationLink ? 'نعم' : '—') },
  { title: 'التاريخ', width: 140, value: (r) => formatDateTime(r.recordedAt) },
];

export function ArchiveTab() {
  const { colors, radius, spacing } = useTheme();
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
      <AppText variant="title" weight="bold">
        {title}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Button label="إضافة لوحة" size="sm" onPress={() => setAdding(true)} />
        <Button
          label="تصدير Excel"
          size="sm"
          variant="secondary"
          disabled={!items.totalCount}
          onPress={() =>
            startExport('تصدير الأرشيف', exportFileName('نسخة تسجيل', 'xlsx'), (target, signal) => exportArchive(api(), target, signal), MIME.xlsx)
          }
        />
        <Button label="تحويل إلى ملف بيانات" size="sm" variant="secondary" disabled={!items.totalCount} onPress={() => setConverting(true)} />
        <Button label="مسح الكل" size="sm" variant="danger" disabled={!items.totalCount} onPress={clearAll} />
      </View>
      <SearchBox onSearch={setSearch} placeholder="بحث باللوحة أو الحي أو الشارع أو المسجل أو الملاحظات" />
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: spacing.sm }}>
        {FILTERS.map((f) => (
          <Pressable
            key={f.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: filter === f.value }}
            onPress={() => setFilter(f.value)}
            style={{
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: filter === f.value ? colors.primary : colors.border,
              backgroundColor: filter === f.value ? colors.primarySoft : colors.surface,
            }}
          >
            <AppText variant="label" color={filter === f.value ? 'primary' : 'textMuted'}>
              {f.label}
            </AppText>
          </Pressable>
        ))}
      </View>
      {items.totalPages > 1 ? (
        <AppText variant="caption" color="textMuted">
          البحث والفلتر يعملان على الصفحة المعروضة.
        </AppText>
      ) : null}

      {rows.length ? (
        <ScrollView horizontal>
          <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface }}>
            <View style={{ flexDirection: 'row', backgroundColor: colors.surfaceRaised }}>
              {COLUMNS.map((c) => (
                <AppText key={c.title} variant="label" color="textMuted" style={{ width: c.width, padding: spacing.sm }}>
                  {c.title}
                </AppText>
              ))}
            </View>
            {rows.map((r) => (
              <Pressable
                key={r.id}
                accessibilityRole="button"
                accessibilityLabel={`صف ${formatPlate(r.normalizedPlate)}`}
                onPress={() => setPicked(r)}
                style={{
                  flexDirection: 'row',
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                  backgroundColor: r.isMatched ? colors.dangerSoft : undefined,
                }}
              >
                {COLUMNS.map((c, i) => (
                  <AppText
                    key={c.title}
                    weight={i === 0 ? 'bold' : undefined}
                    color={i === 1 ? (r.isMatched ? 'danger' : 'success') : undefined}
                    style={{ width: c.width, padding: spacing.sm }}
                    numberOfLines={2}
                  >
                    {c.value(r)}
                  </AppText>
                ))}
              </Pressable>
            ))}
          </View>
        </ScrollView>
      ) : items.items.length ? (
        <EmptyState title="لا توجد نتائج" hint="غيّر البحث أو الفلتر." />
      ) : (
        <EmptyState title="الأرشيف فارغ" hint="كل لوحة تُفرَّغ من تسجيل تُحفظ هنا، حتى بعد حذف التسجيل." />
      )}

      <PaginationBar page={page} totalPages={items.totalPages} totalCount={items.totalCount} onChange={setPage} disabled={archive.isFetching} />

      <Sheet visible={picked !== null} title={picked ? formatPlate(picked.normalizedPlate) : ''} onClose={() => setPicked(null)}>
        {picked ? (
          <View style={{ gap: spacing.sm }}>
            <Button label="نسخ اللوحة" variant="secondary" onPress={() => void copy(formatPlate(picked.normalizedPlate), 'تم نسخ اللوحة.')} fullWidth />
            {picked.locationLink ? (
              <>
                <Button label="فتح الموقع" variant="secondary" onPress={() => void Linking.openURL(picked.locationLink!)} fullWidth />
                <Button label="نسخ الموقع" variant="secondary" onPress={() => void copy(picked.locationLink!, 'تم نسخ رابط الموقع.')} fullWidth />
              </>
            ) : null}
            <Button
              label="تعديل"
              onPress={() => {
                setEditing(picked);
                setPicked(null);
              }}
              fullWidth
            />
            <Button label="حذف" variant="danger" onPress={() => removeRow(picked)} fullWidth />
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
