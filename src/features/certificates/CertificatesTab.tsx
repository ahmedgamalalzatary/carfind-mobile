// The certificates list (contract 10): search by plate or file name, filters (today / all / by
// batch / extracted), old indexed files on request, paged; a card opens the detail.
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText, Badge, Card, EmptyState, ErrorState, LoadingState, PaginationBar, SearchBox, ThemedRefreshControl } from '@/components/ui';
import { useBatches } from '@/features/sorting/queries';
import { formatDateTime } from '@/lib/format';
import { useTheme } from '@/theme';

import { CertificateSheet } from './CertificateSheets';
import { Choices, LabeledSwitch } from '@/components/ui/Choices';
import { useCertificates } from './queries';
import { CERTIFICATE_FILTERS, CERTIFICATE_STATUS, certificateTitle, PAGE_SIZE, vehicleLine, type CertificateFilter, type CertificateItem } from './rules';

export function CertificatesTab() {
  const { spacing } = useTheme();
  const [filter, setFilter] = useState<CertificateFilter>('all');
  const [batchNo, setBatchNo] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [includeIndexed, setIncludeIndexed] = useState(false);
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState<string | null>(null);
  const batches = useBatches(filter === 'batch');
  const list = useCertificates({ filter, batchNo: filter === 'batch' ? batchNo : null, search, includeIndexed, page });

  // Any change of what is listed starts again at the first page.
  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  let body;
  if (list.isPending) body = <LoadingState />;
  else if (list.isError) body = <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />;
  else if (!list.data.items.length)
    body = <EmptyState title="لا توجد شهادات" hint={search ? 'غيّر كلمة البحث أو الفلتر.' : 'تظهر هنا الشهادات التي تصل من Drive.'} />;
  else
    body = (
      <>
        {list.data.items.map((c) => (
          <CertificateCard key={c.id} certificate={c} onPress={() => setOpened(c.id)} />
        ))}
        <PaginationBar
          page={page}
          totalPages={Math.max(1, Math.ceil(list.data.totalCount / PAGE_SIZE))}
          totalCount={list.data.totalCount}
          onChange={setPage}
          disabled={list.isFetching}
        />
      </>
    );

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<ThemedRefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />}
    >
      <SearchBox onSearch={change(setSearch)} placeholder="بحث باللوحة أو اسم الملف" />
      <Choices role="tab" options={CERTIFICATE_FILTERS.map((f) => [f.value, f.label] as const)} value={filter} onChange={change(setFilter)} />
      {filter === 'batch' ? (
        batches.isPending ? (
          <LoadingState />
        ) : (
          <Choices
            role="radio"
            options={[[0, 'أحدث دفعة'] as const, ...(batches.data ?? []).map((b) => [b.batchNo, `دفعة ${b.batchNo}`] as const)]}
            value={batchNo ?? 0}
            onChange={change((v: number) => setBatchNo(v || null))}
          />
        )
      ) : null}
      <LabeledSwitch label="إظهار الملفات القديمة المفهرسة" value={includeIndexed} onChange={change(setIncludeIndexed)} />
      {body}
      <CertificateSheet id={opened} onClose={() => setOpened(null)} />
    </ScrollView>
  );
}

function CertificateCard({ certificate: c, onPress }: { certificate: CertificateItem; onPress: () => void }) {
  const { spacing } = useTheme();
  const status = CERTIFICATE_STATUS[c.status] ?? { label: c.status, tone: 'default' as const };
  const vehicle = vehicleLine(c);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`تفاصيل ${certificateTitle(c)}`} onPress={onPress}>
      <Card tone={c.status === 'Failed' ? 'danger' : c.status === 'NeedsReview' ? 'warning' : 'default'}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
          <AppText weight="bold" color={c.plateDisplay ? 'text' : 'textMuted'}>
            {certificateTitle(c)}
          </AppText>
          <Badge text={status.label} tone={status.tone} />
        </View>
        {vehicle ? <AppText>{vehicle}</AppText> : null}
        <AppText variant="caption" color="textMuted">
          {[c.batchNo !== null ? `دفعة ${c.batchNo}` : null, `أُضيفت ${formatDateTime(c.addedAt)}`, c.driveCreatedAt ? `Drive ${formatDateTime(c.driveCreatedAt)}` : null]
            .filter(Boolean)
            .join(' • ')}
        </AppText>
        {c.isRemovedFromDrive ? (
          <AppText variant="caption" color="danger">
            محذوفة من Drive
          </AppText>
        ) : null}
      </Card>
    </Pressable>
  );
}
