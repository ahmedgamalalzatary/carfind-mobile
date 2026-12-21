// One sort's results (contract 8.4), shown inside the latest-result card and inside an open card of the
// history, as in the first app: the matched plates as a spreadsheet per data file (zoom, columns, coloured
// duplicates, copy / edit / remove on each row), and the plates that were not found.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { api } from '@/api';
import { AppText, Button, Choices, DataTable, EmptyState, ErrorState, Icon, PaginationBar, SearchBox, Spinner, useToast, type CellLook, type IconName, type TableColumn } from '@/components/ui';
import { fileKeys } from '@/features/files/queries';
import { formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { formatPlate } from '@/lib/plate';
import { toneColors, toneInk, useTheme, type Tone } from '@/theme';

import { refreshJobs, sortingKeys } from './queries';
import {
  canEditRecord,
  cellValue,
  duplicateColor,
  filterUnmatched,
  getResults,
  getUnmatched,
  locationUrl,
  matchedPlates,
  opensAtStart,
  resultColumns,
  rowCopyText,
  searchGroups,
  totalPages,
  type JobResults,
  type PickedRow,
  type ResultGroup,
  type ResultRow,
} from './results';
import { ColumnsSheet, RecordEditSheet, RowMenu } from './ResultSheets';
import type { ReferralJob } from './rules';

const UNMATCHED_PAGE_SIZE = 50;
const ZOOM = { min: 50, max: 200, step: 10 };
/** A longer table scrolls inside itself, and can be made taller. */
const LONG_TABLE = 8;
const TABLE_HEIGHT = { normal: 330, tall: 540 };

function useCopy() {
  const toast = useToast();
  return (text: string, done: string) => {
    tick.selection();
    void Clipboard.setStringAsync(text).then(() => toast.show(done, 'success'));
  };
}

const Waiting = ({ text }: { text: string }) => {
  const { spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl }} accessibilityLiveRegion="polite">
      <Spinner size={36} />
      <AppText variant="label" color="textMuted" align="center">
        {text}
      </AppText>
    </View>
  );
};

/** `children` closes the panel: the button that clears or deletes this result. */
export function ResultsPanel({ job, children }: { job: ReferralJob; children?: ReactNode }) {
  const { spacing } = useTheme();
  const [tab, setTab] = useState<'matched' | 'unmatched'>('matched');
  const results = useQuery({
    queryKey: [...sortingKeys.all, job.id, 'results'],
    queryFn: ({ signal }) => getResults(api(), job.id, signal),
    enabled: job.status === 'Completed',
  });

  if (job.status === 'Processing') return <Waiting text="في انتظار اكتمال المعالجة لعرض النتائج…" />;
  if (job.status === 'Failed') return <EmptyState icon="alert-circle-outline" title="فشلت هذه العملية" hint="لا توجد نتائج لعرضها. ابدأ الفرز من جديد." />;
  const matched = results.data ? matchedPlates(results.data) : job.matchedPlatesCount;

  return (
    <View style={{ gap: spacing.md }}>
      <Choices
        role="tab"
        options={[
          ['matched', `المطابقات (${formatNumber(matched)})`, 'check-decagram'],
          ['unmatched', `غير المطابقة (${formatNumber(job.unmatchedPlatesCount)})`, 'format-list-bulleted'],
        ]}
        value={tab}
        onChange={setTab}
      />
      {/* Kept alive under the other tab, so the zoom and the hidden columns are still there on return. */}
      <View style={{ display: tab === 'matched' ? 'flex' : 'none' }}>
        {results.isPending ? (
          <Waiting text="جارٍ جلب النتائج وتلوين المكرر…" />
        ) : results.isError ? (
          <ErrorState message={results.error.message} onRetry={() => void results.refetch()} />
        ) : (
          <MatchedView job={job} results={results.data} matched={matched} />
        )}
      </View>
      {tab === 'unmatched' ? <UnmatchedView jobId={job.id} /> : null}
      {children}
    </View>
  );
}

function MatchedView({ job, results, matched }: { job: ReferralJob; results: JobResults; matched: number }) {
  const { spacing } = useTheme();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [hidden, setHidden] = useState<string[]>([]);
  const [zoom, setZoom] = useState(100);
  /** Data files opened or closed by hand, against how they started. */
  const [toggled, setToggled] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<PickedRow | null>(null);
  const [editing, setEditing] = useState<ResultRow | null>(null);

  const refresh = () => {
    void refreshJobs(queryClient);
    void queryClient.invalidateQueries({ queryKey: fileKeys.dataFiles });
  };

  const files = searchGroups(results.groups, '');
  if (!files.length) return <EmptyState icon="magnify-close" title="لا توجد مطابقات" hint="لم تظهر أي لوحة من الإحالة في ملفات البيانات." />;
  const columns = resultColumns(results);
  const canEdit = canEditRecord(results);
  const shown = searchGroups(files, search);
  const rows = files.reduce((sum, g) => sum + g.rows.length, 0);

  return (
    <View style={{ gap: spacing.md }}>
      <ZoomBar text={`${formatNumber(rows)} سجل في ${formatNumber(files.length)} ملف`} zoom={zoom} onZoom={setZoom} />
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Total label="لوحات مفرزة" value={matched} tone="success" />
        <Total label="مستبعدة" value={job.skippedPlatesCount} tone="pink" />
        <Total label="غير مفرزة" value={job.unmatchedPlatesCount} tone="neutral" />
      </View>
      <ColumnsBar total={columns.length + 1} hidden={hidden.length} onShowAll={() => setHidden([])} onOpen={() => setPicking(true)} />
      <SearchBox onSearch={setSearch} placeholder="بحث باللوحة أو أي قيمة" />
      {shown.length ? (
        shown.map((group) => {
          const index = files.findIndex((f) => f.dataFileId === group.dataFileId);
          // A search opens every file it found something in.
          const open = Boolean(search) || opensAtStart(index, files.length) !== toggled.includes(group.dataFileId);
          return (
            <GroupTable
              key={group.dataFileId}
              group={group}
              results={results}
              columns={columns.filter((c) => !hidden.includes(c.key))}
              zoom={zoom / 100}
              open={open}
              canEdit={canEdit}
              onToggle={() => setToggled((ids) => (ids.includes(group.dataFileId) ? ids.filter((id) => id !== group.dataFileId) : [...ids, group.dataFileId]))}
              onMenu={(row) => setPicked({ ...row, dataFileName: group.dataFileName })}
              onEdit={setEditing}
            />
          );
        })
      ) : (
        <EmptyState icon="magnify-close" title="لا توجد نتائج" hint="غيّر كلمة البحث." />
      )}
      <ColumnsSheet visible={picking} columns={columns} hidden={hidden} onChange={setHidden} onClose={() => setPicking(false)} />
      <RowMenu jobId={job.id} row={picked} canEdit={canEdit} onClose={() => setPicked(null)} onEdit={setEditing} onChanged={refresh} />
      <RecordEditSheet row={editing} onClose={() => setEditing(null)} onSaved={refresh} />
    </View>
  );
}

function ZoomBar({ text, zoom, onZoom }: { text: string; zoom: number; onZoom: (zoom: number) => void }) {
  const { colors, radius, spacing } = useTheme();
  const step = (icon: IconName, label: string, by: number) => {
    const next = Math.min(ZOOM.max, Math.max(ZOOM.min, zoom + by));
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: next === zoom }}
        disabled={next === zoom}
        hitSlop={4}
        onPress={() => {
          tick.light();
          onZoom(next);
        }}
        style={({ pressed }) => ({ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: next === zoom ? 0.35 : pressed ? 0.6 : 1 })}
      >
        <Icon name={icon} size={18} />
      </Pressable>
    );
  };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="caption" weight="bold" color="primary">
          {text}
        </AppText>
        <AppText weight="bold" accessibilityRole="header">
          نتائج الفرز
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised }}>
        {step('plus', 'تكبير الجدول', ZOOM.step)}
        <AppText variant="label" weight="bold" color="info" align="center" style={{ minWidth: 46 }}>
          {`${zoom}%`}
        </AppText>
        {step('minus', 'تصغير الجدول', -ZOOM.step)}
      </View>
    </View>
  );
}

function Total({ label, value, tone }: { label: string; value: number; tone: Tone }) {
  const { colors, radius, spacing } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  const plain = tone === 'neutral';
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${formatNumber(value)}`}
      style={{
        flex: 1,
        alignItems: 'center',
        paddingVertical: spacing.sm + 2,
        paddingHorizontal: spacing.xs,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: plain ? colors.border : `${strong}40`,
        backgroundColor: plain ? colors.inset : soft,
      }}
    >
      <AppText variant="caption" weight="semibold" numberOfLines={1} adjustsFontSizeToFit style={{ color: toneInk(colors, tone) }}>
        {label}
      </AppText>
      <AppText variant="title" weight="bold" numberOfLines={1} adjustsFontSizeToFit style={{ color: plain ? colors.text : strong }}>
        {formatNumber(value)}
      </AppText>
    </View>
  );
}

function ColumnsBar({ total, hidden, onShowAll, onOpen }: { total: number; hidden: number; onShowAll: () => void; onOpen: () => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceRaised,
      }}
    >
      <Icon name={hidden ? 'eye-off-outline' : 'view-column'} color={hidden ? 'warning' : 'primary'} />
      <AppText variant="caption" weight="bold" color="textMuted" style={{ flex: 1 }}>
        {hidden ? `أعمدة مخفية: ${formatNumber(hidden)}` : `أعمدة الجدول: ${formatNumber(total)}`}
      </AppText>
      {hidden ? <Button label="إظهار الكل" size="sm" variant="ghost" onPress={onShowAll} /> : null}
      <Button label="الأعمدة" icon="tune-variant" size="sm" onPress={onOpen} />
    </View>
  );
}

type GroupProps = {
  group: ResultGroup;
  results: JobResults;
  columns: ReturnType<typeof resultColumns>;
  zoom: number;
  open: boolean;
  canEdit: boolean;
  onToggle: () => void;
  onMenu: (row: ResultRow) => void;
  onEdit: (row: ResultRow) => void;
};

function GroupTable({ group, results, columns, zoom, open, canEdit, onToggle, onMenu, onEdit }: GroupProps) {
  const { colors, radius, spacing } = useTheme();
  const copy = useCopy();
  const [tall, setTall] = useState(false);
  const count = `${formatNumber(group.rows.length)} مطابقة`;

  const press = (row: ResultRow) => {
    tick.selection();
    if (canEdit) onEdit(row);
    else onMenu(row);
  };

  const plateColumn: TableColumn<ResultRow> = {
    key: '__plate',
    title: 'رقم اللوحة',
    width: 196,
    cell: (r) => formatPlate(r.normalizedPlate),
    render: (r, look) => {
      const plate = formatPlate(r.normalizedPlate);
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <CellButton look={look} icon="close" tone="danger" label={`خيارات ${plate}`} onPress={() => onMenu(r)} />
          <CellButton look={look} icon="content-copy" tone="neutral" label={`نسخ ${plate}`} onPress={() => copy(rowCopyText(r, results), 'تم نسخ بيانات الصف.')} />
          {canEdit ? <CellButton look={look} icon="playlist-edit" tone="teal" label={`تعديل ${plate}`} onPress={() => onEdit(r)} /> : null}
          <AppText weight="bold" align="center" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, fontSize: look.fontSize, lineHeight: look.fontSize * 1.5, color: look.colors.text }}>
            {plate}
          </AppText>
        </View>
      );
    },
  };

  const dataColumns = columns.map((c): TableColumn<ResultRow> => ({
    key: `${c.kind}-${c.key}`,
    title: c.label,
    width: 116,
    tone: c.kind === 'referral' ? 'success' : undefined,
    cell: (r) => cellValue(r, c) ?? '',
    render:
      c.kind === 'data' && c.key === 'Location'
        ? (r, look) => <LocationCell value={cellValue(r, c)} look={look} />
        : undefined,
  }));

  return (
    <View style={{ gap: spacing.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`ملف ${group.dataFileName}، ${count}`}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          tick.selection();
          onToggle();
        }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          minHeight: 44,
          paddingHorizontal: spacing.md,
          borderRadius: radius.sm,
          borderWidth: 1,
          borderColor: `${colors.info}40`,
          backgroundColor: colors.infoSoft,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <AppText variant="label" weight="bold" color="info" numberOfLines={1} style={{ flex: 1 }}>
          {group.dataFileName}
        </AppText>
        <AppText variant="caption" weight="bold" color="info">
          {count}
        </AppText>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} color="info" />
      </Pressable>
      {open ? (
        <>
          <DataTable
            columns={[plateColumn, ...dataColumns]}
            rows={group.rows}
            rowKey={(r) => String(r.matchResultId)}
            rowLabel={(r) => `صف ${formatPlate(r.normalizedPlate)}`}
            onRowPress={press}
            rowLook={(r) => {
              const fill = duplicateColor(r.colorIndex);
              return fill ? { fill, pastel: true } : undefined;
            }}
            zoom={zoom}
            maxHeight={tall ? TABLE_HEIGHT.tall : TABLE_HEIGHT.normal}
          />
          {group.rows.length > LONG_TABLE ? (
            <Button
              label={tall ? 'تصغير' : 'توسيع'}
              accessibilityLabel={`${tall ? 'تصغير' : 'توسيع'} جدول ${group.dataFileName}`}
              icon={tall ? 'unfold-less-horizontal' : 'unfold-more-horizontal'}
              size="sm"
              variant="ghost"
              onPress={() => {
                tick.selection();
                setTall((v) => !v);
              }}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** A small icon inside the plate cell; it shrinks and grows with the table. */
function CellButton({ look, icon, tone, label, onPress }: { look: CellLook; icon: IconName; tone: Tone; label: string; onPress: () => void }) {
  const size = Math.round(32 * look.zoom);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tick.selection();
        onPress();
      }}
      style={({ pressed }) => ({ width: size, height: size, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}
    >
      <Icon name={icon} size={Math.round(18 * look.zoom)} color={tone === 'neutral' ? 'textMuted' : tone} palette={look.colors} />
    </Pressable>
  );
}

/** A link or coordinates open the map; any other text is shown as it is. */
function LocationCell({ value, look }: { value: string | null; look: CellLook }) {
  const url = locationUrl(value);
  const text = { fontSize: look.fontSize, lineHeight: look.fontSize * 1.5 };
  if (!url) {
    return (
      <AppText align="center" numberOfLines={1} style={[text, { color: look.colors.text }]}>
        {value ?? ''}
      </AppText>
    );
  }
  return (
    <Pressable accessibilityRole="link" accessibilityLabel="فتح الموقع" hitSlop={8} onPress={() => void Linking.openURL(url).catch(() => undefined)}>
      <AppText weight="bold" align="center" numberOfLines={1} style={[text, { color: look.colors.info, textDecorationLine: 'underline' }]}>
        فتح الموقع
      </AppText>
    </Pressable>
  );
}

function UnmatchedView({ jobId }: { jobId: string }) {
  const { colors, radius, spacing } = useTheme();
  const copy = useCopy();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const unmatched = useQuery({
    queryKey: [...sortingKeys.all, jobId, 'unmatched', page],
    queryFn: ({ signal }) => getUnmatched(api(), jobId, page, UNMATCHED_PAGE_SIZE, signal),
    placeholderData: keepPreviousData,
  });

  if (unmatched.isPending) return <Waiting text="جارٍ جلب اللوحات غير المطابقة…" />;
  if (unmatched.isError) return <ErrorState message={unmatched.error.message} onRetry={() => void unmatched.refetch()} />;
  const { items, totalCount } = unmatched.data;
  if (!items.length) return <EmptyState icon="check-all" title="لا توجد لوحات غير مطابقة" hint="كل لوحات الإحالة وُجدت." />;
  const rows = filterUnmatched(items, search);
  const pages = totalPages(totalCount, UNMATCHED_PAGE_SIZE);

  return (
    <View style={{ gap: spacing.md }}>
      <SearchBox onSearch={setSearch} placeholder="بحث باللوحة" />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
          {pages > 1 ? 'البحث والنسخ يعملان على الصفحة المعروضة.' : 'اضغط على اللوحة لنسخها.'}
        </AppText>
        <Button
          label={pages > 1 ? 'نسخ الصفحة' : 'نسخ الكل'}
          icon="content-copy"
          size="sm"
          variant="secondary"
          disabled={!rows.length}
          onPress={() => copy(rows.map((r) => formatPlate(r.normalizedPlate)).join('\n'), `تم نسخ ${formatNumber(rows.length)} لوحة.`)}
        />
      </View>
      {rows.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.inset }}>
          {rows.map((r) => {
            const plate = formatPlate(r.normalizedPlate);
            return (
              <Pressable
                key={r.referralPlateId}
                accessibilityRole="button"
                accessibilityLabel={`نسخ ${plate}`}
                onPress={() => copy(plate, 'تم نسخ اللوحة.')}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.xs + 2,
                  minHeight: 40,
                  paddingHorizontal: spacing.md,
                  borderRadius: radius.sm,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: pressed ? colors.primarySoft : colors.surface,
                })}
              >
                <Icon name="car" size={15} color="textSubtle" />
                <AppText variant="label" weight="bold">
                  {plate}
                </AppText>
                <Icon name="content-copy" size={14} color="textSubtle" />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <EmptyState icon="magnify-close" title="لا توجد نتائج" hint="غيّر كلمة البحث." />
      )}
      <PaginationBar page={page} totalPages={pages} totalCount={totalCount} itemLabel="لوحة" onChange={setPage} disabled={unmatched.isFetching} />
    </View>
  );
}
