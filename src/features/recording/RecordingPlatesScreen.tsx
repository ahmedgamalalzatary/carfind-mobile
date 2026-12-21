// The plates of one recording (contract 6): all or wanted only, paged by the server; search and
// "copy all" work on the loaded page.
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Linking, View } from 'react-native';

import { ActionBar, AppText, Badge, Button, Card, Choices, DetailsBox, EmptyState, ErrorState, Field, InfoChips, LoadingState, PaginationBar, PlateTag, SearchBox, SectionHeader, ThemedRefreshControl, useToast } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

import { useRecordingPlates } from './queries';
import { filterRecordedPlates, type RecordedPlate } from './rules';

function useCopy() {
  const toast = useToast();
  return async (text: string, done: string) => {
    await Clipboard.setStringAsync(text);
    toast.show(done, 'success');
  };
}

function PlateCard({ row }: { row: RecordedPlate }) {
  const { colors, spacing } = useTheme();
  const copy = useCopy();
  const plate = formatPlate(row.normalizedPlate);
  const place = [row.district, row.street].filter(Boolean).join(' - ');
  return (
    <Card accessibilityLabel={`لوحة ${plate}`} style={row.isMatched ? { borderColor: `${colors.primary}80`, borderWidth: 1.5, backgroundColor: colors.primarySoft } : null}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <PlateTag plate={plate} tone={row.isMatched ? 'success' : 'default'} />
        <Badge
          text={row.isMatched ? 'مطلوبة' : 'سليمة'}
          tone={row.isMatched ? 'primary' : 'default'}
          icon={row.isMatched ? 'check-decagram' : undefined}
        />
      </View>
      {row.bankName || row.vehicleTypeInCheckFile ? (
        <DetailsBox>
          <Field label="البنك" value={row.bankName} />
          <Field label="النوع في ملف التشييك" value={row.vehicleTypeInCheckFile} />
        </DetailsBox>
      ) : null}
      <InfoChips
        items={[
          { icon: 'car-outline', text: row.vehicleType, tone: 'info' },
          { icon: 'map-marker-outline', text: place, tone: 'teal' },
          { icon: 'account-outline', text: row.recorderName },
          { icon: 'note-text-outline', text: row.notes, tone: 'warning' },
          { icon: 'clock-outline', text: formatDateTime(row.recordedAt), tone: 'neutral' },
        ]}
      />
      <ActionBar
        actions={[
          { label: 'نسخ اللوحة', icon: 'content-copy', onPress: () => void copy(plate, 'تم نسخ اللوحة.') },
          row.locationLink ? { label: 'الموقع', icon: 'map-marker-outline', tone: 'teal', onPress: () => void Linking.openURL(row.locationLink!) } : null,
          row.locationLink ? { label: 'نسخ الموقع', icon: 'link-variant', tone: 'info', onPress: () => void copy(row.locationLink!, 'تم نسخ رابط الموقع.') } : null,
        ]}
      />
    </Card>
  );
}

export function RecordingPlatesScreen() {
  const { id = '', name = '' } = useLocalSearchParams<{ id: string; name: string }>();
  const { spacing } = useTheme();
  const copy = useCopy();
  const [matchedOnly, setMatchedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const plates = useRecordingPlates(id, matchedOnly, page);

  const header = (
    <View style={{ gap: spacing.sm }}>
      {name ? (
        <SectionHeader title={name} subtitle="لوحات التسجيل" icon="road-variant" />
      ) : null}
      <Choices
        role="tab"
        options={[
          ['all', 'كل اللوحات', 'format-list-bulleted'],
          ['matched', 'المطلوبة', 'check-decagram'],
        ]}
        value={matchedOnly ? 'matched' : 'all'}
        onChange={(v) => {
          setMatchedOnly(v === 'matched');
          setPage(1);
        }}
      />
      <SearchBox onSearch={setSearch} placeholder="بحث باللوحة أو الحي أو الشارع" />
    </View>
  );

  if (plates.isPending) return <LoadingState />;
  if (plates.isError) return <ErrorState message={plates.error.message} onRetry={() => void plates.refetch()} />;
  const rows = filterRecordedPlates(plates.data.items, search);

  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => String(r.id)}
      refreshControl={<ThemedRefreshControl refreshing={plates.isRefetching} onRefresh={() => void plates.refetch()} />}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={{ gap: spacing.sm }}>
          {header}
          <Button
            label="نسخ كل اللوحات"
            icon="content-copy"
            size="sm"
            variant="secondary"
            disabled={!rows.length}
            onPress={() => void copy(rows.map((r) => formatPlate(r.normalizedPlate)).join('\n'), 'تم نسخ اللوحات.')}
          />
          {plates.data.totalPages > 1 ? (
            <AppText variant="caption" color="textMuted">
              البحث والنسخ يعملان على الصفحة المعروضة.
            </AppText>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        plates.data.items.length ? (
          <EmptyState title="لا توجد نتائج" hint="غيّر كلمة البحث." />
        ) : (
          <EmptyState title={matchedOnly ? 'لا توجد لوحات مطلوبة' : 'لا توجد لوحات'} hint="تظهر اللوحات هنا بعد التفريغ." />
        )
      }
      renderItem={({ item }) => <PlateCard row={item} />}
      ListFooterComponent={
        <PaginationBar page={page} totalPages={plates.data.totalPages} totalCount={plates.data.totalCount} onChange={setPage} disabled={plates.isFetching} />
      }
    />
  );
}
