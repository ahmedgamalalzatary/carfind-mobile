// Matched plates (contract 11) of the admin's group, or of one member: by source (live check /
// recording archive) with counts, searched by plate or member on the server, paged; a row opens
// its details with the map link and a copy.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { AppText, Avatar, Badge, Button, Card, DetailsBox, Divider, EmptyState, ErrorState, Field, FilterChips, Icon, InfoChips, LoadingState, PaginationBar, PlateTag, SearchBox, Sheet, ThemedRefreshControl, useToast } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { useTheme } from '@/theme';

import { matchedPlates } from './api';
import { filterBySource, PAGE_SIZE, placeText, SOURCE_LABELS, sourceCounts, type MatchedPlateRow, type PlateSource } from './rules';

export function MatchedPlatesScreen({ userId, name }: { userId?: string; name?: string }) {
  const { spacing } = useTheme();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [source, setSource] = useState<PlateSource | 'all'>('all');
  const [opened, setOpened] = useState<MatchedPlateRow | null>(null);
  const list = useQuery({
    queryKey: ['admin', 'matched-plates', userId ?? 'group', page, search],
    queryFn: ({ signal }) => matchedPlates(api(), userId, page, search, signal),
    placeholderData: keepPreviousData,
  });

  let body;
  if (list.isPending) body = <LoadingState />;
  else if (list.isError) body = <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />;
  else {
    const counts = sourceCounts(list.data.items);
    const rows = filterBySource(list.data.items, source);
    body = (
      <>
        <FilterChips<PlateSource | 'all'>
          options={[
            { value: 'all', label: 'الكل', count: counts.all, icon: 'layers' },
            { value: 'LiveCheck', label: SOURCE_LABELS.LiveCheck, count: counts.LiveCheck, icon: 'radar' },
            { value: 'Archive', label: SOURCE_LABELS.Archive, count: counts.Archive, icon: 'microphone' },
          ]}
          value={source}
          onChange={setSource}
        />
        {rows.length ? (
          rows.map((r) => <PlateCard key={`${r.source}-${r.id}`} row={r} onPress={() => setOpened(r)} />)
        ) : (
          <EmptyState title="لا توجد لوحات مطابقة" hint={search ? 'غيّر كلمة البحث.' : 'تظهر هنا اللوحات المطلوبة التي وجدها الفريق.'} />
        )}
        <PaginationBar
          page={page}
          totalPages={Math.max(1, Math.ceil(list.data.totalCount / PAGE_SIZE))}
          totalCount={list.data.totalCount}
          onChange={setPage}
          disabled={list.isFetching}
        />
      </>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<ThemedRefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />}
    >
      {name ? (
        <AppText variant="title" weight="bold">
          {`لوحات ${name} المطابقة`}
        </AppText>
      ) : null}
      <SearchBox
        placeholder="بحث باللوحة أو العضو"
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
      />
      {body}
      <PlateSheet row={opened} onClose={() => setOpened(null)} />
    </ScrollView>
  );
}

function PlateCard({ row: r, onPress }: { row: MatchedPlateRow; onPress: () => void }) {
  const { colors, spacing } = useTheme();
  const place = placeText(r);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`تفاصيل ${r.rawPlate}`} onPress={onPress}>
      <Card style={{ borderColor: `${r.source === 'LiveCheck' ? colors.teal : colors.warning}70` }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
          <PlateTag plate={r.rawPlate} tone="danger" />
          <Badge text={SOURCE_LABELS[r.source] ?? r.source} tone={r.source === 'LiveCheck' ? 'teal' : 'warning'} icon={r.source === 'LiveCheck' ? 'radar' : 'microphone'} />
        </View>
        <Divider />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Avatar size={32} />
          <AppText weight="semibold" style={{ flex: 1 }}>
            {[r.userFullName, r.vehicleType].filter(Boolean).join(' • ')}
          </AppText>
          <Icon name="chevron-left" color="textSubtle" />
        </View>
        <InfoChips
          items={[
            { icon: 'map-marker-outline', text: place, tone: 'teal' },
            { icon: 'clock-outline', text: formatDateTime(r.recordedAt), tone: 'neutral' },
          ]}
        />
      </Card>
    </Pressable>
  );
}

function PlateSheet({ row: r, onClose }: { row: MatchedPlateRow | null; onClose: () => void }) {
  const { spacing } = useTheme();
  const toast = useToast();
  if (!r) return null;
  const place = placeText(r);
  const copy = async () => {
    const text = [r.rawPlate, r.vehicleType, place, r.userFullName, formatDateTime(r.recordedAt), r.locationLink].filter(Boolean).join('\n');
    await Clipboard.setStringAsync(text);
    toast.show('تم النسخ.', 'success');
  };
  return (
    <Sheet visible title={r.rawPlate} icon="alert-octagon" iconTone="danger" onClose={onClose}>
      <View style={{ gap: spacing.md }}>
        <DetailsBox>
          <Field label="المصدر" value={SOURCE_LABELS[r.source] ?? r.source} />
          <Field label="اللوحة كما سُمعت" value={r.rawPlate} />
          <Field label="العضو" value={r.userFullName} />
          <Field label="المسجّل" value={r.recorderName} />
          <Field label="نوع المركبة" value={r.vehicleType} />
          <Field label="الحي / الشارع" value={place} />
          <Field label="الوقت" value={formatDateTime(r.recordedAt)} />
          <Field label="ملاحظات" value={r.notes} />
        </DetailsBox>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {r.locationLink ? (
            <View style={{ flex: 1 }}>
              <Button label="فتح الموقع" icon="map-marker-outline" onPress={() => void Linking.openURL(r.locationLink!)} fullWidth />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <Button label="نسخ" icon="content-copy" variant="secondary" onPress={() => void copy()} fullWidth />
          </View>
        </View>
      </View>
    </Sheet>
  );
}
