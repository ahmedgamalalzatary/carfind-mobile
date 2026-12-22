// Matched plates (contract 11) of the admin's group, or of one member, in the first app's look: searched by
// plate, member or recorder on the server, paged, as a table or as cards. The server cannot filter by source, so
// that filter and its two counts cover the page shown, and say so when there are more pages.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import {
  ActionBar,
  AppText,
  Avatar,
  Badge,
  Card,
  CellButton,
  Choices,
  DataTable,
  Divider,
  EmptyState,
  ErrorState,
  FilterChips,
  Icon,
  IconButton,
  InfoChips,
  LoadingState,
  PaginationBar,
  PlateTag,
  SearchBox,
  StatTile,
  ThemedRefreshControl,
  useToast,
  ZoomPill,
  type TableColumn,
} from '@/components/ui';
import { locationUrl } from '@/features/sorting/results';
import { formatDateTime, formatNumber } from '@/lib/format';
import { tick } from '@/lib/haptics';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { matchedPlates } from './api';
import { MatchedPlateSheet, SOURCE_LOOK } from './MatchedPlateSheet';
import { filterBySource, placeText, PLATES_PAGE, SOURCE_LABELS, sourceCounts, type MatchedPlateRow, type PlateSource } from './rules';

const HEIGHT = { normal: 440, tall: 680 };
const ROW = 40;

const openMap = (link: string) => void Linking.openURL(link).catch(() => undefined);
const rowKey = (r: MatchedPlateRow) => `${r.source}-${r.id}`;

export function MatchedPlatesScreen({ userId }: { userId?: string }) {
  const { spacing } = useTheme();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [source, setSource] = useState<PlateSource | 'all'>('all');
  const [view, setView] = useState<'table' | 'cards'>('table');
  const [opened, setOpened] = useState<MatchedPlateRow | null>(null);
  const list = useQuery({
    queryKey: ['admin', 'matched-plates', userId ?? 'group', page, search],
    queryFn: ({ signal }) => matchedPlates(api(), userId, page, search, signal),
    placeholderData: keepPreviousData,
  });

  const copy = (r: MatchedPlateRow) => {
    tick.selection();
    void Clipboard.setStringAsync(formatPlate(r.normalizedPlate)).then(() => toast.show('تم نسخ اللوحة.', 'success'));
  };

  let body;
  if (list.isPending) body = <LoadingState label="جارٍ تحميل اللوحات المطابقة" />;
  else if (list.isError) body = <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />;
  else {
    const counts = sourceCounts(list.data.items);
    const rows = filterBySource(list.data.items, source);
    const pages = Math.max(1, Math.ceil(list.data.totalCount / PLATES_PAGE));
    body = (
      <>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <StatTile slim label="المطابقات" value={list.data.totalCount} icon="check-circle" tone="primary" />
          <StatTile slim label="تشييك مباشر" value={counts.LiveCheck} icon={SOURCE_LOOK.LiveCheck.icon} tone="teal" />
          <StatTile slim label="أرشيف التسجيل" value={counts.Archive} icon={SOURCE_LOOK.Archive.icon} tone="warning" />
        </View>
        {pages > 1 ? (
          <AppText variant="caption" color="textMuted">
            عدد التشييك والأرشيف، والتصفية بينهما، للوحات هذه الصفحة.
          </AppText>
        ) : null}
        <FilterChips<PlateSource | 'all'>
          options={[
            { value: 'all', label: 'الكل', icon: 'layers' },
            { value: 'LiveCheck', label: SOURCE_LABELS.LiveCheck, icon: SOURCE_LOOK.LiveCheck.icon },
            { value: 'Archive', label: SOURCE_LABELS.Archive, icon: SOURCE_LOOK.Archive.icon },
          ]}
          value={source}
          onChange={setSource}
        />
        <Choices<'table' | 'cards'>
          role="tab"
          options={[
            ['table', 'جدول', 'table-large'],
            ['cards', 'بطاقات', 'view-agenda'],
          ]}
          value={view}
          onChange={setView}
        />
        {!rows.length ? (
          <EmptyState
            icon="magnify-close"
            title={list.data.items.length ? 'لا توجد لوحات من هذا المصدر في هذه الصفحة' : search ? `لا توجد مطابقات لبحثك «${search}»` : 'لا توجد لوحات مطابقة حالياً'}
            hint={list.data.items.length || search ? undefined : 'تظهر اللوحات المطلوبة هنا فور رصدها في التسجيل أو التشييك المباشر.'}
          />
        ) : view === 'table' ? (
          <PlatesTable rows={rows} firstNo={source === 'all' ? (page - 1) * PLATES_PAGE + 1 : 1} onOpen={setOpened} onCopy={copy} />
        ) : (
          rows.map((r) => <PlateCard key={rowKey(r)} row={r} onOpen={() => setOpened(r)} onCopy={() => copy(r)} />)
        )}
        <PaginationBar page={page} totalPages={pages} totalCount={list.data.totalCount} itemLabel="لوحة مطابقة" onChange={setPage} disabled={list.isFetching} />
      </>
    );
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, padding: spacing.lg, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<ThemedRefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />}
      >
        <SearchBox
          placeholder="بحث باللوحة أو اسم الباحث"
          onSearch={(v) => {
            setSearch(v);
            setPage(1);
          }}
        />
        {body}
      </ScrollView>
      {opened ? <MatchedPlateSheet row={opened} onClose={() => setOpened(null)} /> : null}
    </>
  );
}

type NumberedRow = MatchedPlateRow & { no: number };

function PlatesTable({ rows, firstNo, onOpen, onCopy }: { rows: MatchedPlateRow[]; firstNo: number; onOpen: (row: MatchedPlateRow) => void; onCopy: (row: MatchedPlateRow) => void }) {
  const { spacing } = useTheme();
  const [zoom, setZoom] = useState(100);
  const [tall, setTall] = useState(false);
  const numbered = rows.map((r, i): NumberedRow => ({ ...r, no: firstNo + i }));

  const text = (key: string, title: string, width: number, cell: (r: NumberedRow) => string | null): TableColumn<NumberedRow> => ({ key, title, width, cell: (r) => cell(r)?.trim() || '—' });
  const columns: TableColumn<NumberedRow>[] = [
    { ...text('no', '#', 48, (r) => String(r.no)), color: () => 'textSubtle' },
    {
      ...text('plate', 'رقم اللوحة', 135, () => null),
      render: (r, look) => {
        const plate = formatPlate(r.normalizedPlate);
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`نسخ ${plate}`}
            onPress={() => onCopy(r)}
            style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, opacity: pressed ? 0.6 : 1 })}
          >
            <AppText weight="bold" color="primary" numberOfLines={1} style={{ fontSize: look.fontSize * 1.05, lineHeight: look.fontSize * 1.6 }}>
              {plate}
            </AppText>
            <Icon name="content-copy" size={Math.round(12 * look.zoom)} color="textSubtle" palette={look.colors} />
          </Pressable>
        );
      },
    },
    { ...text('source', 'المصدر', 120, (r) => SOURCE_LABELS[r.source] ?? r.source), bold: true, color: (r) => SOURCE_LOOK[r.source]?.tone },
    { ...text('member', 'اسم الباحث', 140, (r) => r.userFullName), bold: true },
    text('recorder', 'المسجل', 105, (r) => r.recorderName),
    text('type', 'نوع المركبة', 100, (r) => r.vehicleType),
    text('district', 'الحي', 115, (r) => r.district),
    text('street', 'الشارع', 115, (r) => r.street),
    {
      ...text('map', 'الموقع', 64, () => null),
      render: (r, look) => {
        const link = locationUrl(r.locationLink);
        return link ? (
          <View style={{ alignItems: 'center' }}>
            <CellButton look={look} icon="map-marker" tone="info" label={`موقع ${formatPlate(r.normalizedPlate)}`} onPress={() => openMap(link)} />
          </View>
        ) : (
          <AppText align="center" color="textSubtle">
            —
          </AppText>
        );
      },
    },
    text('date', 'تاريخ وتوقيت الرصد', 220, (r) => formatDateTime(r.recordedAt)),
    text('notes', 'ملاحظات', 160, (r) => r.notes),
    {
      ...text('details', 'التفاصيل', 72, () => null),
      render: (r, look) => (
        <View style={{ alignItems: 'center' }}>
          <CellButton look={look} icon="information-outline" tone="neutral" label={`تفاصيل ${formatPlate(r.normalizedPlate)}`} onPress={() => onOpen(r)} />
        </View>
      ),
    },
  ];

  return (
    <Card style={{ padding: spacing.md }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flexGrow: 1 }}>
          <Badge text={`${formatNumber(rows.length)} لوحة في الصفحة`} tone="primary" icon="table-large" />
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
      <DataTable
        columns={columns}
        rows={numbered}
        rowKey={rowKey}
        rowLabel={(r) => `صف ${formatPlate(r.normalizedPlate)}`}
        onRowPress={(r) => {
          tick.selection();
          onOpen(r);
        }}
        zoom={zoom / 100}
        maxHeight={tall ? HEIGHT.tall : HEIGHT.normal}
      />
    </Card>
  );
}

function PlateCard({ row: r, onOpen, onCopy }: { row: MatchedPlateRow; onOpen: () => void; onCopy: () => void }) {
  const { colors, spacing } = useTheme();
  const look = SOURCE_LOOK[r.source];
  const plate = formatPlate(r.normalizedPlate);
  const link = locationUrl(r.locationLink);
  return (
    <Card style={{ borderColor: `${colors[look?.tone ?? 'primary']}59` }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
        <PlateTag plate={plate} tone="success" />
        <Badge text={SOURCE_LABELS[r.source] ?? r.source} tone={look?.tone} icon={look?.icon} />
      </View>
      <Divider />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
        <Avatar size={30} />
        <AppText weight="semibold" style={{ flexGrow: 1, flexShrink: 1 }}>
          {r.userFullName}
        </AppText>
        {r.recorderName?.trim() && r.recorderName !== r.userFullName ? <Badge text={`تسجيل: ${r.recorderName}`} /> : null}
      </View>
      <InfoChips
        items={[
          { icon: 'car', text: r.vehicleType, tone: 'info' },
          { icon: 'map-marker-outline', text: placeText(r), tone: 'teal' },
          { icon: 'clock-outline', text: formatDateTime(r.recordedAt), tone: 'neutral' },
        ]}
      />
      {r.notes?.trim() ? (
        <AppText variant="caption" color="textMuted" numberOfLines={2}>
          {`ملاحظة: ${r.notes}`}
        </AppText>
      ) : null}
      <ActionBar
        actions={[
          link ? { label: 'الموقع', accessibilityLabel: `موقع ${plate}`, icon: 'map-marker', tone: 'teal', onPress: () => openMap(link) } : null,
          { label: 'نسخ', accessibilityLabel: `نسخ ${plate}`, icon: 'content-copy', onPress: onCopy },
          { label: 'التفاصيل', accessibilityLabel: `تفاصيل ${plate}`, icon: 'information-outline', tone: 'neutral', onPress: onOpen },
        ]}
      />
    </Card>
  );
}
