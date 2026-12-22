// The admin's members (contract 11), in the first app's look: search, paged; a card shows what the member may
// do and has every action on it, and opens the member's details.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { ActionBar, afterPopup, AppText, Avatar, Badge, Card, Divider, EmptyState, ErrorState, Icon, LoadingState, PaginationBar, SearchBox, ThemedRefreshControl } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import { listMembers } from './api';
import { MemberSheet, type MemberView } from './MemberSheet';
import { teamKeys } from './queries';
import { MEMBER_PERMISSIONS, PAGE_SIZE, PERMISSION_SHORT, type Member } from './rules';
import { useMemberActions } from './useMemberActions';

const openPlates = (m: Member) => router.push({ pathname: '/matched-plates', params: { userId: m.id, name: m.fullName } });

export function TeamScreen() {
  const { colors, spacing } = useTheme();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  /** A new number empties the search box, which keeps its own text. */
  const [round, setRound] = useState(0);
  const [opened, setOpened] = useState<{ member: Member; view: MemberView } | null>(null);
  const list = useQuery({
    queryKey: teamKeys.page(page, search),
    queryFn: ({ signal }) => listMembers(api(), page, search, signal),
    placeholderData: keepPreviousData,
  });
  const actions = useMemberActions(() => {
    // The last one on the last page: that page is gone.
    if (page > 1 && list.data?.items.length === 1) setPage(page - 1);
  });

  const close = () => setOpened(null);
  /** The sheet has to be gone before a question or a page comes up. */
  const leave = (next: () => void) => {
    close();
    afterPopup(next);
  };

  let body;
  if (list.isPending) body = <LoadingState label="جارٍ تحميل أعضاء الفريق" />;
  else if (list.isError) body = <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />;
  else if (!list.data.items.length)
    body = search ? (
      <EmptyState
        icon="account-search"
        title="لا يوجد باحث بهذا الاسم"
        hint="تأكد من الاسم أو اعرض الجميع."
        action={{
          label: 'إلغاء البحث وعرض الجميع',
          onPress: () => {
            setSearch('');
            setPage(1);
            setRound((n) => n + 1);
          },
        }}
      />
    ) : (
      <EmptyState icon="account-group-outline" title="لا يوجد أعضاء في مجموعتك حالياً" hint="يضيف المشرف العام الأعضاء إلى مجموعتك." />
    );
  else
    body = (
      <>
        {list.data.items.map((m) => (
          <MemberCard key={m.id} member={m} onOpen={(view) => setOpened({ member: m, view })} onRemove={() => void actions.remove(m)} />
        ))}
        <PaginationBar
          page={page}
          totalPages={Math.max(1, Math.ceil(list.data.totalCount / PAGE_SIZE))}
          totalCount={list.data.totalCount}
          itemLabel="عضو"
          onChange={setPage}
          disabled={list.isFetching}
        />
      </>
    );

  return (
    <View style={{ flex: 1 }}>
      <View style={{ gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, backgroundColor: colors.background }}>
        <SearchBox
          key={round}
          placeholder="بحث عن باحث ميداني باسمه"
          onSearch={(v) => {
            setSearch(v);
            setPage(1);
          }}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name="account-group" size={22} color="primary" />
          <AppText weight="bold" accessibilityRole="header" style={{ flex: 1 }}>
            أعضاء المجموعة الميدانية
          </AppText>
          {list.data ? <Badge text={`${formatNumber(list.data.totalCount)} عضو`} tone="primary" /> : null}
        </View>
      </View>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.lg, gap: spacing.md }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<ThemedRefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} />}
      >
        {body}
      </ScrollView>
      {opened ? (
        <MemberSheet
          key={opened.member.id}
          member={opened.member}
          startAt={opened.view}
          onClose={close}
          onPlates={(m) => leave(() => openPlates(m))}
          onResetDevice={(m) => leave(() => void actions.resetDevice(m))}
          onRemove={(m) => leave(() => void actions.remove(m))}
        />
      ) : null}
    </View>
  );
}

function MemberCard({ member: m, onOpen, onRemove }: { member: Member; onOpen: (view: MemberView) => void; onRemove: () => void }) {
  const { colors, spacing } = useTheme();
  return (
    <Card style={{ borderColor: `${m.isActive ? colors.primary : colors.danger}40` }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`العضو ${m.fullName}`} onPress={() => onOpen('details')} style={({ pressed }) => ({ gap: spacing.md, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Avatar active={m.isActive} size={48} />
          <View style={{ flex: 1, gap: spacing.xxs }}>
            <AppText weight="bold" numberOfLines={1}>
              {m.fullName}
            </AppText>
            <AppText variant="caption" color="textMuted" numberOfLines={1} style={{ writingDirection: 'ltr', textAlign: 'right' }}>
              {m.email}
            </AppText>
          </View>
          <Badge text={m.isActive ? 'نشط' : 'موقوف'} tone={m.isActive ? 'primary' : 'danger'} />
        </View>
        <Divider />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 }}>
          {MEMBER_PERMISSIONS.map((k) => (
            <View key={k} accessible accessibilityLabel={`${PERMISSION_SHORT[k]}: ${m.permissions[k] ? 'مفعّلة' : 'غير مفعّلة'}`}>
              <Badge text={PERMISSION_SHORT[k]} tone={m.permissions[k] ? 'primary' : 'default'} icon={m.permissions[k] ? 'check-circle' : 'close-circle-outline'} />
            </View>
          ))}
        </View>
      </Pressable>
      <ActionBar
        actions={[
          { label: 'الصلاحيات', accessibilityLabel: `صلاحيات ${m.fullName}`, icon: 'tune', onPress: () => onOpen('permissions') },
          { label: 'الملفات', accessibilityLabel: `ملفات الفرز لـ ${m.fullName}`, icon: 'folder-account', tone: 'teal', onPress: () => onOpen('files') },
          { label: 'المطابقات', accessibilityLabel: `اللوحات المطابقة لـ ${m.fullName}`, icon: 'text-box-check', tone: 'warning', onPress: () => openPlates(m) },
          { label: 'تعديل', accessibilityLabel: `تعديل بيانات ${m.fullName}`, icon: 'playlist-edit', tone: 'info', onPress: () => onOpen('edit') },
          { label: 'إزالة', accessibilityLabel: `إزالة ${m.fullName} من المجموعة`, icon: 'trash-can-outline', tone: 'danger', onPress: onRemove },
        ]}
      />
    </Card>
  );
}
