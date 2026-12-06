// The plates of one recording (contract 6): all or wanted only, paged by the server; search and
// "copy all" work on the loaded page.
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Linking, Pressable, View } from 'react-native';

import { AppText, Badge, Button, Card, EmptyState, ErrorState, LoadingState, PaginationBar, PlateTag, SearchBox, ThemedRefreshControl, useToast } from '@/components/ui';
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
  const { spacing } = useTheme();
  const copy = useCopy();
  const plate = formatPlate(row.normalizedPlate);
  const place = [row.district, row.street].filter(Boolean).join(' - ');
  return (
    <Card tone={row.isMatched ? 'danger' : 'default'} accessibilityLabel={`لوحة ${plate}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <PlateTag plate={plate} tone={row.isMatched ? 'danger' : 'default'} />
        <Badge
          text={row.isMatched ? 'مطلوبة' : 'سليمة'}
          tone={row.isMatched ? 'danger' : 'success'}
          icon={row.isMatched ? 'alert-octagon' : 'shield-check'}
        />
      </View>
      {row.bankName ? <AppText>{`البنك: ${row.bankName}`}</AppText> : null}
      {row.vehicleTypeInCheckFile ? <AppText>{`النوع في ملف التشييك: ${row.vehicleTypeInCheckFile}`}</AppText> : null}
      {row.vehicleType ? <AppText color="textMuted">{`النوع: ${row.vehicleType}`}</AppText> : null}
      {place ? <AppText color="textMuted">{place}</AppText> : null}
      {row.recorderName ? <AppText color="textMuted">{`المسجل: ${row.recorderName}`}</AppText> : null}
      {row.notes ? <AppText color="textMuted">{row.notes}</AppText> : null}
      <AppText variant="caption" color="textMuted">
        {formatDateTime(row.recordedAt)}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Button label="نسخ اللوحة" size="sm" variant="ghost" onPress={() => void copy(plate, 'تم نسخ اللوحة.')} />
        {row.locationLink ? (
          <>
            <Button label="الموقع" size="sm" variant="ghost" onPress={() => void Linking.openURL(row.locationLink!)} />
            <Button label="نسخ الموقع" size="sm" variant="ghost" onPress={() => void copy(row.locationLink!, 'تم نسخ رابط الموقع.')} />
          </>
        ) : null}
      </View>
    </Card>
  );
}

export function RecordingPlatesScreen() {
  const { id = '', name = '' } = useLocalSearchParams<{ id: string; name: string }>();
  const { colors, radius, spacing } = useTheme();
  const copy = useCopy();
  const [matchedOnly, setMatchedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const plates = useRecordingPlates(id, matchedOnly, page);

  const tabs = [
    [false, 'كل اللوحات'],
    [true, 'المطلوبة'],
  ] as const;

  const header = (
    <View style={{ gap: spacing.sm }}>
      {name ? (
        <AppText variant="title" weight="bold">
          {name}
        </AppText>
      ) : null}
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: spacing.sm }}>
        {tabs.map(([value, label]) => (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityState={{ selected: matchedOnly === value }}
            onPress={() => {
              setMatchedOnly(value);
              setPage(1);
            }}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: spacing.sm,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: matchedOnly === value ? colors.primary : colors.border,
              backgroundColor: matchedOnly === value ? colors.primarySoft : colors.surface,
            }}
          >
            <AppText weight="bold" color={matchedOnly === value ? 'primary' : 'textMuted'}>
              {label}
            </AppText>
          </Pressable>
        ))}
      </View>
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
