// Live-check history (contract 5): sessions and every checked plate, with exports, edits, deletes and
// convert-to-data-file. Search and the wanted/clean filter work on the loaded page (the server pages
// without searching).
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { ActionBar, AppText, Badge, Banner, Button, Card, CheckMark, Choices, EmptyState, ErrorState, FilterChips, Icon, InfoChips, LoadingState, MetricStrip, PaginationBar, SearchBox, SectionHeader, SelectionBar, ThemedRefreshControl, useConfirm, useToast } from '@/components/ui';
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
  const { spacing } = useTheme();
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

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: spacing.lg, paddingBottom: 0, gap: spacing.sm }}>
        <Choices<Tab>
          role="tab"
          options={[
            ['sessions', 'الجلسات', 'layers-outline'],
            ['plates', 'كل اللوحات', 'table-large'],
          ]}
          value={tab}
          onChange={setTab}
        />
        <ActionBar
          actions={[
            {
              label: 'تصدير الكل',
              accessibilityLabel: 'تصدير كل اللوحات',
              icon: 'microsoft-excel',
              onPress: () => startExport('تصدير كل لوحات التشييك', exportFileName('لوحات التشييك', 'xlsx'), (target, signal) => exportAllPlates(api(), target, signal), MIME.xlsx),
            },
            { label: 'لملف بيانات', accessibilityLabel: 'تحويل إلى ملف بيانات', icon: 'database-arrow-right-outline', tone: 'info', onPress: () => setConvertOpen(true) },
            { label: 'حذف الكل', icon: 'delete-sweep-outline', tone: 'danger', onPress: removeAll },
          ]}
        />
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

  const switchSelecting = () => {
    setSelecting((v) => !v);
    setSelected([]);
  };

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
          {selecting ? (
            <SelectionBar text={`${formatNumber(selected.length)} محددة`}>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button
                  label={`تصدير المحدد (${formatNumber(selected.length)})`}
                  icon="microsoft-excel"
                  size="sm"
                  disabled={!selected.length}
                  onPress={exportSelected}
                  style={{ flex: 1 }}
                />
                <Button label="إلغاء التحديد" size="sm" variant="ghost" onPress={switchSelecting} />
              </View>
            </SelectionBar>
          ) : (
            <Button label="تحديد جلسات" icon="checkbox-multiple-marked-outline" size="sm" variant="ghost" onPress={switchSelecting} style={{ alignSelf: 'flex-start' }} />
          )}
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
          <Card accessibilityLabel={`جلسة ${item.displayName}`} selected={selecting && isSelected}>
            <Pressable
              accessibilityRole={selecting ? 'checkbox' : 'button'}
              accessibilityState={selecting ? { checked: isSelected } : { expanded: open === item.id }}
              accessibilityLabel={selecting ? `تحديد ${item.displayName}` : `عرض لوحات ${item.displayName}`}
              onPress={() => (selecting ? toggleSelected(item.id) : setOpen(open === item.id ? null : item.id))}
              style={{ gap: spacing.sm }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                {selecting ? <CheckMark checked={isSelected} /> : null}
                <View style={{ flex: 1 }}>
                  <SectionHeader
                    title={item.displayName}
                    subtitle={formatDateTime(item.startedAt)}
                    icon="shield-search"
                    tone={item.matchedCount ? 'danger' : 'primary'}
                    trailing={
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                        <Badge text={status.label} tone={status.tone} />
                        {selecting ? null : <Icon name={open === item.id ? 'chevron-up' : 'chevron-down'} size={22} color="textMuted" />}
                      </View>
                    }
                  />
                </View>
              </View>
              <MetricStrip
                items={[
                  { label: 'لوحة', value: item.totalPlates },
                  { label: 'مطلوبة', value: item.matchedCount, tone: item.matchedCount ? 'danger' : 'neutral' },
                  { label: 'سليمة', value: item.unmatchedCount, tone: 'success' },
                ]}
              />
              <InfoChips items={[{ icon: 'account-outline', text: item.recorderName }]} />
            </Pressable>
            {running ? <Banner tone="warning" message="الجلسة ما زالت تعمل. أوقفها من شاشة التشييك المباشر قبل الحذف أو التعديل." /> : null}
            {!selecting ? (
              <ActionBar
                actions={[
                  {
                    label: 'تصدير Excel',
                    icon: 'microsoft-excel',
                    onPress: () =>
                      startExport(`تصدير «${item.displayName}»`, exportFileName(item.displayName, 'xlsx'), (target, signal) => exportSession(api(), item.id, target, signal), MIME.xlsx),
                  },
                  { label: 'حذف', icon: 'trash-can-outline', tone: 'danger', disabled: running, onPress: () => remove(item) },
                ]}
              />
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
  const { spacing } = useTheme();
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
          <FilterChips options={PLATE_FILTERS} value={filter} onChange={setFilter} />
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
