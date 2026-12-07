// The certificates list (contract 10): search by plate or file name, filters (today / all / by
// batch / extracted), old indexed files on request, paged; a card opens the detail.
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText, Badge, Card, DetailsBox, EmptyState, ErrorState, FilterChips, Icon, InfoChips, LabeledSwitch, LoadingState, PaginationBar, PlateTag, SearchBox, ThemedRefreshControl, type IconName } from '@/components/ui';
import { useBatches } from '@/features/sorting/queries';
import { formatDateTime } from '@/lib/format';
import { useTheme } from '@/theme';

import { CertificateSheet } from './CertificateSheets';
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
      <FilterChips options={CERTIFICATE_FILTERS} value={filter} onChange={change(setFilter)} />
      {filter === 'batch' ? (
        batches.isPending ? (
          <LoadingState />
        ) : (
          <FilterChips
            role="radio"
            options={[{ value: 0, label: 'أحدث دفعة' }, ...(batches.data ?? []).map((b) => ({ value: b.batchNo, label: `دفعة ${b.batchNo}` }))]}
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
          {c.plateDisplay ? <PlateTag plate={certificateTitle(c)} /> : <AppText weight="bold" color="textMuted" style={{ flex: 1 }}>{certificateTitle(c)}</AppText>}
          <Badge text={status.label} tone={status.tone} />
        </View>
        <InfoChips
          items={[
            { icon: 'layers', text: c.batchNo !== null ? `دفعة ${c.batchNo}` : null, tone: 'violet' },
            { icon: 'calendar-plus', text: `أُضيفت ${formatDateTime(c.addedAt)}`, tone: 'neutral' },
            { icon: 'google-drive', text: c.driveCreatedAt ? `Drive ${formatDateTime(c.driveCreatedAt)}` : null, tone: 'teal' },
          ]}
        />
        {vehicle ? (
          <DetailsBox>
            <Spec icon="car-outline" text={[c.make, c.model].filter((v) => v?.trim()).join(' ')} />
            <Spec icon="palette-outline" text={c.color} />
            <Spec icon="bank-outline" text={c.lessor} />
          </DetailsBox>
        ) : null}
        {c.isRemovedFromDrive ? <Badge text="محذوفة من Drive" tone="danger" icon="cloud-off-outline" /> : null}
      </Card>
    </Pressable>
  );
}

/** One fact about the car, with its icon. */
function Spec({ icon, text }: { icon: IconName; text: string | null | undefined }) {
  const { spacing } = useTheme();
  if (!text?.trim()) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Icon name={icon} size={18} color="primary" />
      <AppText variant="label" weight="semibold" style={{ flex: 1 }}>
        {text}
      </AppText>
    </View>
  );
}
