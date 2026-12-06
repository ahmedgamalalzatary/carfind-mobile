// The admin's members (contract 11): search, paged; a card opens the member's sheet.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { AppText, Avatar, Badge, Card, EmptyState, ErrorState, LoadingState, PaginationBar, SearchBox, ThemedRefreshControl } from '@/components/ui';
import { PERMISSION_INFO } from '@/features/account/permissions';
import { formatDate } from '@/lib/format';
import { useTheme } from '@/theme';

import { listMembers } from './api';
import { MemberSheet } from './MemberSheet';
import { teamKeys } from './queries';
import { MEMBER_PERMISSIONS, PAGE_SIZE, type Member } from './rules';

export function TeamScreen() {
  const { spacing } = useTheme();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [opened, setOpened] = useState<Member | null>(null);
  const list = useQuery({
    queryKey: teamKeys.page(page, search),
    queryFn: ({ signal }) => listMembers(api(), page, search, signal),
    placeholderData: keepPreviousData,
  });

  let body;
  if (list.isPending) body = <LoadingState />;
  else if (list.isError) body = <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />;
  else if (!list.data.items.length) body = <EmptyState title="لا يوجد أعضاء" hint={search ? 'غيّر كلمة البحث.' : 'يضيف المشرف العام الأعضاء إلى مجموعتك.'} />;
  else
    body = (
      <>
        {list.data.items.map((m) => (
          <MemberCard key={m.id} member={m} onPress={() => setOpened(m)} />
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
      <SearchBox
        placeholder="بحث بالاسم"
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
      />
      {body}
      {opened ? <MemberSheet key={opened.id} member={opened} onClose={() => setOpened(null)} /> : null}
    </ScrollView>
  );
}

function MemberCard({ member: m, onPress }: { member: Member; onPress: () => void }) {
  const { spacing } = useTheme();
  const granted = MEMBER_PERMISSIONS.filter((k) => m.permissions[k]);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`العضو ${m.fullName}`} onPress={onPress}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar active={m.isActive} />
          <View style={{ flex: 1, gap: spacing.xxs }}>
            <AppText weight="bold" numberOfLines={1}>
              {m.fullName}
            </AppText>
            <AppText variant="caption" color="textMuted" numberOfLines={1} style={{ writingDirection: 'ltr', textAlign: 'right' }}>
              {m.email}
            </AppText>
          </View>
          <Badge text={m.isActive ? 'نشط' : 'موقوف'} tone={m.isActive ? 'success' : 'danger'} />
        </View>
        <AppText variant="caption" color="textSubtle">{`انضم ${formatDate(m.createdAt)}`}</AppText>
        {granted.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {granted.map((k) => (
              <Badge key={k} text={PERMISSION_INFO[k].label} tone="success" icon="check-circle" />
            ))}
          </View>
        ) : (
          <AppText variant="caption" color="textMuted">
            بلا صلاحيات إضافية
          </AppText>
        )}
      </Card>
    </Pressable>
  );
}
