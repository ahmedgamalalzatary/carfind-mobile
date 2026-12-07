// The admin's members (contract 11): search, paged; a card opens the member's sheet.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { ActionBar, AppText, Avatar, Badge, Card, Divider, EmptyState, ErrorState, InfoChips, LoadingState, PaginationBar, SearchBox, SectionHeader, ThemedRefreshControl } from '@/components/ui';
import { PERMISSION_INFO } from '@/features/account/permissions';
import { formatDate, formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { listMembers } from './api';
import { MemberSheet } from './MemberSheet';
import { teamKeys } from './queries';
import { MEMBER_PERMISSIONS, PAGE_SIZE, type Member } from './rules';

export function TeamScreen() {
  const { spacing } = useTheme();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [opened, setOpened] = useState<{ member: Member; startAt: 'member' | 'files' } | null>(null);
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
        <SectionHeader title="أعضاء المجموعة الميدانية" icon="account-group" trailing={<Badge text={`${formatNumber(list.data.totalCount)} عضو`} tone="success" />} />
        {list.data.items.map((m) => (
          <MemberCard key={m.id} member={m} onOpen={(startAt) => setOpened({ member: m, startAt })} />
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
      {opened ? <MemberSheet key={`${opened.member.id}-${opened.startAt}`} member={opened.member} startAt={opened.startAt} onClose={() => setOpened(null)} /> : null}
    </ScrollView>
  );
}

function MemberCard({ member: m, onOpen }: { member: Member; onOpen: (startAt: 'member' | 'files') => void }) {
  const { spacing } = useTheme();
  const granted = MEMBER_PERMISSIONS.filter((k) => m.permissions[k]);
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityLabel={`العضو ${m.fullName}`} onPress={() => onOpen('member')} style={{ gap: spacing.md }}>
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
        <Divider />
        <InfoChips items={[{ icon: 'calendar-account-outline', text: `انضم ${formatDate(m.createdAt)}`, tone: 'neutral' }]} />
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
      </Pressable>
      <ActionBar
        actions={[
          { label: 'الصلاحيات', accessibilityLabel: `صلاحيات ${m.fullName}`, icon: 'shield-key-outline', onPress: () => onOpen('member') },
          { label: 'ملفات الفرز', accessibilityLabel: `ملفات الفرز لـ ${m.fullName}`, icon: 'folder-account-outline', tone: 'teal', onPress: () => onOpen('files') },
          {
            label: 'المطابقات',
            accessibilityLabel: `اللوحات المطابقة لـ ${m.fullName}`,
            icon: 'alert-decagram-outline',
            tone: 'warning',
            onPress: () => router.push({ pathname: '/matched-plates', params: { userId: m.id, name: m.fullName } }),
          },
        ]}
      />
    </Card>
  );
}
