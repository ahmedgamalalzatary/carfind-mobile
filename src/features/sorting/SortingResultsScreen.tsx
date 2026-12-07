// One sort's results (contract 8.4): the matched plates as a spreadsheet (zoom, hide/show columns,
// duplicates coloured) or a list, grouped by data file; the unmatched plates, paged. Search, copy,
// edit or remove a row, append everything to the check file, share and export.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { toApiError } from '@/api/errors';
import { ActionBar, AppText, Button, Card, Chip, Choices, DetailsBox, EmptyState, ErrorState, Field, ListHeading, LoadingState, PaginationBar, PlateTag, SearchBox, SectionHeader, Sheet, ThemedRefreshControl, useToast } from '@/components/ui';
import { useExport } from '@/features/files/ExportSheet';
import { exportFileName, MIME } from '@/lib/files';
import { formatNumber } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { sortingKeys } from './queries';
import { AppendToCheckFileSheet, RecordEditSheet, RowActionsSheet } from './ResultSheets';
import {
  canEditRecord,
  cellValue,
  duplicateColor,
  exportReport,
  filterResultRows,
  filterUnmatched,
  flattenResults,
  getResults,
  getUnmatched,
  resultColumns,
  totalPages,
  whatsAppLink,
  type FlatRow,
  type ReportKind,
} from './results';

const UNMATCHED_PAGE_SIZE = 50;
const ZOOMS = [0.8, 1, 1.25, 1.5];

function useCopy() {
  const toast = useToast();
  return (text: string, done: string) => {
    void Clipboard.setStringAsync(text).then(() => toast.show(done, 'success'));
  };
}

export function SortingResultsScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { spacing } = useTheme();
  const toast = useToast();
  const startExport = useExport();
  const [tab, setTab] = useState<'matched' | 'unmatched'>('matched');
  const [appending, setAppending] = useState(false);
  const [exporting, setExporting] = useState(false);

  const share = async () => {
    try {
      await Linking.openURL((await whatsAppLink(api(), id)).shareUrl);
    } catch (error) {
      toast.show(toApiError(error).message, 'error');
    }
  };

  const report = (kind: ReportKind, label: string) => {
    setExporting(false);
    startExport(label, exportFileName(label, 'xlsx'), (target, signal) => exportReport(api(), id, kind, target, signal), MIME.xlsx);
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: spacing.lg, paddingBottom: 0, gap: spacing.sm }}>
        <Choices
          role="tab"
          options={[
            ['matched', 'المطابقة', 'check-decagram-outline'],
            ['unmatched', 'غير المطابقة', 'close-circle-outline'],
          ]}
          value={tab}
          onChange={setTab}
        />
        <ActionBar
          actions={[
            { label: 'لملف التشييك', accessibilityLabel: 'إضافة الكل لملف التشييك', icon: 'file-check-outline', tone: 'teal', onPress: () => setAppending(true) },
            { label: 'واتساب', icon: 'whatsapp', onPress: () => void share() },
            { label: 'تصدير', icon: 'download-outline', tone: 'info', onPress: () => setExporting(true) },
          ]}
        />
      </View>
      {tab === 'matched' ? <MatchedView jobId={id} /> : <UnmatchedView jobId={id} />}
      <AppendToCheckFileSheet key={appending ? 'open' : 'closed'} jobId={id} visible={appending} onClose={() => setAppending(false)} />
      <Sheet visible={exporting} title="تصدير نتيجة الفرز" icon="microsoft-excel" onClose={() => setExporting(false)}>
        <View style={{ gap: spacing.sm }}>
          <Button label="التقرير الكامل" variant="secondary" onPress={() => report('full', 'تقرير الفرز')} fullWidth />
          <Button label="المطابقة فقط" variant="secondary" onPress={() => report('matched', 'المطابقة')} fullWidth />
          <Button label="غير المطابقة فقط" variant="secondary" onPress={() => report('unmatched', 'غير المطابقة')} fullWidth />
        </View>
      </Sheet>
    </View>
  );
}

function MatchedView({ jobId }: { jobId: string }) {
  const { colors, radius, spacing } = useTheme();
  const copy = useCopy();
  const queryClient = useQueryClient();
  const [view, setView] = useState<'table' | 'list'>('table');
  const [search, setSearch] = useState('');
  const [hidden, setHidden] = useState<string[]>([]);
  const [zoom, setZoom] = useState(1);
  const [picked, setPicked] = useState<FlatRow | null>(null);
  const [editing, setEditing] = useState<FlatRow | null>(null);
  const results = useQuery({ queryKey: [...sortingKeys.all, jobId, 'results'], queryFn: ({ signal }) => getResults(api(), jobId, signal) });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: sortingKeys.all });

  if (results.isPending) return <LoadingState />;
  if (results.isError) return <ErrorState message={results.error.message} onRetry={() => void results.refetch()} />;
  const columns = resultColumns(results.data);
  const shownColumns = columns.filter((c) => !hidden.includes(c.key));
  const all = flattenResults(results.data);
  const rows = filterResultRows(all, search);
  const groups = [...new Set(rows.map((r) => r.dataFileName))];
  const canEdit = canEditRecord(results.data);
  const width = (base: number) => Math.round(base * zoom);
  const zoomIndex = ZOOMS.indexOf(zoom);

  const stripe = (row: FlatRow) => {
    const color = duplicateColor(row.colorIndex);
    return color ? { borderStartWidth: 6, borderStartColor: color } : { borderStartWidth: 6, borderStartColor: 'transparent' };
  };

  return (
    <ScrollView
      refreshControl={<ThemedRefreshControl refreshing={results.isRefetching} onRefresh={() => void results.refetch()} />}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
    >
      <ListHeading title={`${formatNumber(all.length)} نتيجة مطابقة`} />
      <Choices
        role="tab"
        options={[
          ['table', 'جدول', 'table-large'],
          ['list', 'قائمة', 'view-agenda-outline'],
        ]}
        value={view}
        onChange={setView}
      />
      <SearchBox onSearch={setSearch} placeholder="بحث باللوحة أو أي قيمة" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Button
          label="نسخ كل اللوحات"
          icon="content-copy"
          size="sm"
          variant="secondary"
          disabled={!rows.length}
          onPress={() => copy([...new Set(rows.map((r) => formatPlate(r.normalizedPlate)))].join('\n'), 'تم نسخ اللوحات.')}
        />
        {view === 'table' ? (
          <>
            <Button label="تصغير" icon="magnify-minus-outline" size="sm" variant="ghost" disabled={zoomIndex <= 0} onPress={() => setZoom(ZOOMS[zoomIndex - 1]!)} />
            <Button label="تكبير" icon="magnify-plus-outline" size="sm" variant="ghost" disabled={zoomIndex >= ZOOMS.length - 1} onPress={() => setZoom(ZOOMS[zoomIndex + 1]!)} />
          </>
        ) : null}
      </View>
      {view === 'table' && columns.length ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="label" color="textMuted">
            الأعمدة المعروضة
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {columns.map((c) => {
              const on = !hidden.includes(c.key);
              return (
                <Chip
                  key={c.key}
                  label={c.label}
                  accessibilityLabel={`عمود ${c.label}`}
                  selected={on}
                  onPress={() => setHidden((h) => (on ? [...h, c.key] : h.filter((k) => k !== c.key)))}
                />
              );
            })}
          </View>
        </View>
      ) : null}

      {!all.length ? (
        <EmptyState title="لا توجد لوحات مطابقة" hint="لم تظهر أي لوحة من الإحالة في ملفات البيانات." />
      ) : !rows.length ? (
        <EmptyState title="لا توجد نتائج" hint="غيّر كلمة البحث." />
      ) : (
        groups.map((group) => (
          <View key={group} style={{ gap: spacing.sm }}>
            <SectionHeader title={`ملف: ${group}`} icon="file-excel-outline" tone="primary" />
            {view === 'table' ? (
              <ScrollView horizontal>
                <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface }}>
                  <View style={{ flexDirection: 'row', backgroundColor: colors.surfaceRaised, borderStartWidth: 6, borderStartColor: 'transparent' }}>
                    {[{ key: '__plate', label: 'اللوحة' }, ...shownColumns].map((c) => (
                      <AppText key={c.key} variant="label" weight="bold" color="textMuted" style={{ width: width(c.key === '__plate' ? 110 : 120), padding: spacing.sm, fontSize: 12 * zoom }}>
                        {c.label}
                      </AppText>
                    ))}
                  </View>
                  {rows
                    .filter((r) => r.dataFileName === group)
                    .map((r, n) => (
                      <Pressable
                        key={r.matchResultId}
                        accessibilityRole="button"
                        accessibilityLabel={`صف ${formatPlate(r.normalizedPlate)}`}
                        onPress={() => setPicked(r)}
                        style={[{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: n % 2 ? colors.inset : undefined }, stripe(r)]}
                      >
                        <AppText weight="bold" style={{ width: width(110), padding: spacing.sm, fontSize: 14 * zoom }}>
                          {formatPlate(r.normalizedPlate)}
                        </AppText>
                        {shownColumns.map((c) => (
                          <AppText key={c.key} numberOfLines={3} style={{ width: width(120), padding: spacing.sm, fontSize: 13 * zoom }}>
                            {cellValue(r, c) ?? '—'}
                          </AppText>
                        ))}
                      </Pressable>
                    ))}
                </View>
              </ScrollView>
            ) : (
              rows
                .filter((r) => r.dataFileName === group)
                .map((r) => (
                  <Pressable key={r.matchResultId} accessibilityRole="button" accessibilityLabel={`لوحة ${formatPlate(r.normalizedPlate)}`} onPress={() => setPicked(r)}>
                    <Card style={stripe(r)}>
                      <PlateTag plate={formatPlate(r.normalizedPlate)} tone="success" />
                      {columns.some((c) => cellValue(r, c)) ? (
                        <DetailsBox>
                          {columns.map((c) => (
                            <Field key={c.key} label={c.label} value={cellValue(r, c)} />
                          ))}
                        </DetailsBox>
                      ) : null}
                    </Card>
                  </Pressable>
                ))
            )}
          </View>
        ))
      )}
      <RowActionsSheet
        jobId={jobId}
        row={picked}
        canEdit={canEdit}
        onClose={() => setPicked(null)}
        onEdit={setEditing}
        onChanged={refresh}
        onCopy={copy}
      />
      <RecordEditSheet row={editing} onClose={() => setEditing(null)} onSaved={refresh} />
    </ScrollView>
  );
}

function UnmatchedView({ jobId }: { jobId: string }) {
  const { spacing } = useTheme();
  const copy = useCopy();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const unmatched = useQuery({
    queryKey: [...sortingKeys.all, jobId, 'unmatched', page],
    queryFn: ({ signal }) => getUnmatched(api(), jobId, page, UNMATCHED_PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });

  if (unmatched.isPending) return <LoadingState />;
  if (unmatched.isError) return <ErrorState message={unmatched.error.message} onRetry={() => void unmatched.refetch()} />;
  const rows = filterUnmatched(unmatched.data.items, search);
  const pages = totalPages(unmatched.data.totalCount, UNMATCHED_PAGE_SIZE);

  return (
    <ScrollView
      refreshControl={<ThemedRefreshControl refreshing={unmatched.isRefetching} onRefresh={() => void unmatched.refetch()} />}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
      keyboardShouldPersistTaps="handled"
    >
      <ListHeading title={`${formatNumber(unmatched.data.totalCount)} لوحة غير مطابقة`} />
      <SearchBox onSearch={setSearch} placeholder="بحث باللوحة" />
      <Button
        label="نسخ لوحات الصفحة"
        icon="content-copy"
        size="sm"
        variant="secondary"
        disabled={!rows.length}
        onPress={() => copy(rows.map((r) => formatPlate(r.normalizedPlate)).join('\n'), 'تم نسخ اللوحات.')}
      />
      {pages > 1 ? (
        <AppText variant="caption" color="textMuted">
          البحث والنسخ يعملان على الصفحة المعروضة.
        </AppText>
      ) : null}
      {rows.length ? (
        rows.map((r) => (
          <Card key={r.referralPlateId} accessibilityLabel={`لوحة ${formatPlate(r.normalizedPlate)}`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <PlateTag plate={formatPlate(r.normalizedPlate)} />
              <Button label="نسخ" icon="content-copy" size="sm" variant="ghost" onPress={() => copy(formatPlate(r.normalizedPlate), 'تم نسخ اللوحة.')} />
            </View>
            {r.rawPlate !== r.normalizedPlate ? <AppText variant="caption" color="textMuted">{`كما في الإحالة: ${r.rawPlate}`}</AppText> : null}
          </Card>
        ))
      ) : (
        <EmptyState title={unmatched.data.items.length ? 'لا توجد نتائج' : 'لا توجد لوحات غير مطابقة'} hint={unmatched.data.items.length ? 'غيّر كلمة البحث.' : 'كل لوحات الإحالة وُجدت.'} />
      )}
      <PaginationBar page={page} totalPages={pages} totalCount={unmatched.data.totalCount} onChange={setPage} disabled={unmatched.isFetching} />
    </ScrollView>
  );
}
