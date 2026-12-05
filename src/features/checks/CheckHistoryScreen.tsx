// Live-check history (contract 5): sessions and every checked plate, with exports, edits, deletes and
// convert-to-data-file. Search and the wanted/clean filter work on the loaded page (the server pages
// without searching).
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import {
  AppText,
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PaginationBar,
  SearchBox,
  ThemedRefreshControl,
  useConfirm,
  useToast,
} from '@/components/ui';
import { useExport } from '@/features/files/ExportSheet';
import { exportFileName, MIME } from '@/lib/files';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { deleteAllSessions, deleteRow, deleteSession, exportAllPlates, exportSession, exportSessions } from './api';
import { ConvertSheet } from './ConvertSheet';
import { EditRowSheet } from './EditRowSheet';
import { PlateRowCard } from './PlateRowCard';
import { refreshChecks, useAllPlates, useCheckSessions, useSessionPlates } from './queries';
import {
  filterPlates,
  filterSessions,
  isRunning,
  SESSION_STATUS,
  type CheckRow,
  type CheckSessionSummary,
  type PlateFilter,
} from './rules';

type Tab = 'sessions' | 'plates';

export function CheckHistoryScreen() {
  const { colors, radius, spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const startExport = useExport();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('sessions');
  const [convertOpen, setConvertOpen] = useState(false);
  const [editing, setEditing] = useState<CheckRow | null>(null);

  const removeRow = (row: CheckRow) => {
    void confirm({ title: 'حذف اللوحة؟', message: 'تُحذف هذه اللوحة من السجل نهائياً.', confirmLabel: 'حذف', destructive: true }).then(
      async (yes) => {
        if (!yes) return;
        try {
          await deleteRow(api(), row.id);
          toast.show('تم حذف اللوحة.', 'success');
          void refreshChecks(queryClient);
        } catch (error) {
          toast.show(toApiError(error).message, 'error');
        }
      },
    );
  };

  const removeAll = () => {
    void confirm({
      title: 'حذف كل جلسات التشييك؟',
      message: 'تُحذف كل الجلسات ولوحاتها من السجل نهائياً.',
      confirmLabel: 'حذف الكل',
      destructive: true,
    }).then(async (yes) => {
      if (!yes) return;
      try {
        const count = await deleteAllSessions(api());
        toast.show(count ? `تم حذف ${formatNumber(count)} جلسة.` : 'لا توجد جلسات للحذف.', 'success');
        void refreshChecks(queryClient);
      } catch (error) {
        toast.show(toApiError(error).message, 'error');
      }
    });
  };

  const tabs = [
    ['sessions', 'الجلسات'],
    ['plates', 'كل اللوحات'],
  ] as const;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: spacing.lg, paddingBottom: 0, gap: spacing.sm }}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: spacing.sm }}>
          {tabs.map(([value, label]) => (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === value }}
              onPress={() => setTab(value)}
              style={{
                flex: 1,
                alignItems: 'center',
                paddingVertical: spacing.sm,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: tab === value ? colors.primary : colors.border,
                backgroundColor: tab === value ? colors.primarySoft : colors.surface,
              }}
            >
              <AppText weight="bold" color={tab === value ? 'primary' : 'textMuted'}>
                {label}
              </AppText>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <Button
            label="تصدير كل اللوحات"
            size="sm"
            variant="secondary"
            onPress={() =>
              startExport('تصدير كل لوحات التشييك', exportFileName('لوحات التشييك', 'xlsx'), (target, signal) =>
                exportAllPlates(api(), target, signal),
              MIME.xlsx)
            }
          />
          <Button label="تحويل إلى ملف بيانات" size="sm" variant="secondary" onPress={() => setConvertOpen(true)} />
          <Button label="حذف الكل" size="sm" variant="danger" onPress={removeAll} />
        </View>
      </View>

      {tab === 'sessions' ? (
        <SessionsTab onEdit={setEditing} onDeleteRow={removeRow} />
      ) : (
        <AllPlatesTab onEdit={setEditing} onDeleteRow={removeRow} />
      )}

      <EditRowSheet row={editing} onClose={() => setEditing(null)} />
      <ConvertSheet visible={convertOpen} onClose={() => setConvertOpen(false)} />
    </View>
  );
}

function SessionsTab({ onEdit, onDeleteRow }: { onEdit: (row: CheckRow) => void; onDeleteRow: (row: CheckRow) => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const startExport = useExport();
  const queryClient = useQueryClient();
  const sessions = useCheckSessions();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  if (sessions.isPending) return <LoadingState />;
  if (sessions.isError) return <ErrorState message={sessions.error.message} onRetry={() => void sessions.refetch()} />;

  const shown = filterSessions(sessions.data, search);
  const toggleSelected = (id: string) => setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const remove = (s: CheckSessionSummary) => {
    void confirm({
      title: 'حذف الجلسة؟',
      message: `تُحذف «${s.displayName}» ولوحاتها (${formatNumber(s.totalPlates)}) نهائياً.`,
      confirmLabel: 'حذف',
      destructive: true,
    }).then(async (yes) => {
      if (!yes) return;
      try {
        await deleteSession(api(), s.id);
        toast.show('تم حذف الجلسة.', 'success');
        void refreshChecks(queryClient);
      } catch (error) {
        toast.show(toApiError(error).message, 'error');
      }
    });
  };

  const exportSelected = () =>
    startExport(`تصدير ${formatNumber(selected.length)} جلسة`, exportFileName('جلسات التشييك', 'xlsx'), (target, signal) =>
      exportSessions(api(), selected, target, signal),
    MIME.xlsx);

  return (
    <FlatList
      data={shown}
      keyExtractor={(s) => s.id}
      refreshControl={<ThemedRefreshControl refreshing={sessions.isRefetching} onRefresh={() => void sessions.refetch()} />}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={{ gap: spacing.sm }}>
          <SearchBox onSearch={setSearch} placeholder="بحث باسم الجلسة أو المسجل" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            <Button
              label={selecting ? 'إلغاء التحديد' : 'تحديد جلسات'}
              size="sm"
              variant="ghost"
              onPress={() => {
                setSelecting((v) => !v);
                setSelected([]);
              }}
            />
            {selecting ? (
              <Button
                label={`تصدير المحدد (${formatNumber(selected.length)})`}
                size="sm"
                disabled={!selected.length}
                onPress={exportSelected}
              />
            ) : null}
          </View>
        </View>
      }
      ListEmptyComponent={
        sessions.data.length ? (
          <EmptyState title="لا توجد نتائج" hint="غيّر كلمة البحث." />
        ) : (
          <EmptyState title="لا توجد جلسات تشييك بعد" hint="كل تشييك يدوي أو مباشر يظهر هنا." />
        )
      }
      renderItem={({ item }) => {
        const status = SESSION_STATUS[item.status];
        const running = isRunning(item.status);
        const isSelected = selected.includes(item.id);
        return (
          <Card accessibilityLabel={`جلسة ${item.displayName}`}>
            <Pressable
              accessibilityRole={selecting ? 'checkbox' : 'button'}
              accessibilityState={selecting ? { checked: isSelected } : { expanded: open === item.id }}
              accessibilityLabel={selecting ? `تحديد ${item.displayName}` : `عرض لوحات ${item.displayName}`}
              onPress={() => (selecting ? toggleSelected(item.id) : setOpen(open === item.id ? null : item.id))}
              style={{ gap: spacing.xs }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                {selecting ? <AppText weight="bold">{isSelected ? '☑' : '☐'}</AppText> : null}
                <AppText weight="bold" style={{ flex: 1 }}>
                  {item.displayName}
                </AppText>
                <Badge text={status.label} tone={status.tone} />
              </View>
              {item.recorderName ? <AppText color="textMuted">{`المسجل: ${item.recorderName}`}</AppText> : null}
              <AppText>{`${formatNumber(item.totalPlates)} لوحة • ${formatNumber(item.matchedCount)} مطلوبة • ${formatNumber(item.unmatchedCount)} سليمة`}</AppText>
              <AppText variant="caption" color="textMuted">
                {formatDateTime(item.startedAt)}
              </AppText>
            </Pressable>
            {running ? <Banner tone="warning" message="الجلسة ما زالت تعمل. أوقفها من شاشة التشييك المباشر قبل الحذف أو التعديل." /> : null}
            {!selecting ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <Button
                  label="تصدير Excel"
                  size="sm"
                  variant="secondary"
                  onPress={() =>
                    startExport(`تصدير «${item.displayName}»`, exportFileName(item.displayName, 'xlsx'), (target, signal) =>
                      exportSession(api(), item.id, target, signal),
                    MIME.xlsx)
                  }
                />
                <Button label="حذف" size="sm" variant="danger" disabled={running} onPress={() => remove(item)} />
              </View>
            ) : null}
            {open === item.id && !selecting ? (
              <SessionPlates session={item} onEdit={onEdit} onDeleteRow={onDeleteRow} />
            ) : null}
          </Card>
        );
      }}
    />
  );
}

function SessionPlates({
  session,
  onEdit,
  onDeleteRow,
}: {
  session: CheckSessionSummary;
  onEdit: (row: CheckRow) => void;
  onDeleteRow: (row: CheckRow) => void;
}) {
  const { spacing } = useTheme();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const plates = useSessionPlates(session.id, page);
  const locked = isRunning(session.status);

  if (plates.isPending) return <LoadingState />;
  if (plates.isError) return <ErrorState message={plates.error.message} onRetry={() => void plates.refetch()} />;
  const rows = filterPlates(plates.data.items, search, 'all');

  return (
    <View style={{ gap: spacing.sm }}>
      <SearchBox onSearch={setSearch} placeholder="بحث في لوحات الصفحة" />
      {rows.length ? (
        rows.map((row) => (
          <PlateRowCard key={row.id} row={row} locked={locked} onEdit={() => onEdit(row)} onDelete={() => onDeleteRow(row)} />
        ))
      ) : (
        <AppText color="textMuted">{plates.data.items.length ? 'لا توجد لوحات مطابقة للبحث في هذه الصفحة.' : 'لا توجد لوحات.'}</AppText>
      )}
      <PaginationBar page={page} totalPages={plates.data.totalPages} totalCount={plates.data.totalCount} onChange={setPage} disabled={plates.isFetching} />
    </View>
  );
}

const PLATE_FILTERS: { value: PlateFilter; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'matched', label: 'المطلوبة' },
  { value: 'clean', label: 'السليمة' },
];

function AllPlatesTab({ onEdit, onDeleteRow }: { onEdit: (row: CheckRow) => void; onDeleteRow: (row: CheckRow) => void }) {
  const { colors, radius, spacing } = useTheme();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PlateFilter>('all');
  // A row here does not say its session; if that session still records, the server refuses the
  // edit or delete and its message is shown.
  const plates = useAllPlates(page);

  if (plates.isPending) return <LoadingState />;
  if (plates.isError) return <ErrorState message={plates.error.message} onRetry={() => void plates.refetch()} />;
  const rows = filterPlates(plates.data.items, search, filter);

  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => String(r.id)}
      refreshControl={<ThemedRefreshControl refreshing={plates.isRefetching} onRefresh={() => void plates.refetch()} />}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={{ gap: spacing.sm }}>
          <SearchBox onSearch={setSearch} placeholder="بحث باللوحة أو الشارع أو الحي أو المسجل" />
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: spacing.sm }}>
            {PLATE_FILTERS.map((f) => (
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
          {plates.data.totalPages > 1 ? (
            <AppText variant="caption" color="textMuted">
              البحث والفلتر يعملان على الصفحة المعروضة.
            </AppText>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        plates.data.items.length ? (
          <EmptyState title="لا توجد نتائج" hint="غيّر البحث أو الفلتر." />
        ) : (
          <EmptyState title="لا توجد لوحات بعد" hint="اللوحات التي تفحصها تظهر هنا." />
        )
      }
      renderItem={({ item }) => (
        <PlateRowCard row={item} locked={false} onEdit={() => onEdit(item)} onDelete={() => onDeleteRow(item)} />
      )}
      ListFooterComponent={
        <PaginationBar page={page} totalPages={plates.data.totalPages} totalCount={plates.data.totalCount} onChange={setPage} disabled={plates.isFetching} />
      }
    />
  );
}
