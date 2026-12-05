// Every area of the shells, as placeholders until its phase (docs/phases.md). Areas behind a
// permission explain themselves when it is off.
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText, Card } from '@/components/ui';
import { PermissionGate } from '@/features/account/PermissionGate';
import { ManualCheckCard } from '@/features/checks/ManualCheckCard';
import { LiveCheckPanel } from '@/features/live/LiveCheckPanel';
import { RecordingPanel } from '@/features/recording/RecordingPanel';
import { JobsHistory } from '@/features/sorting/JobsHistory';
import { LatestJobCard } from '@/features/sorting/LatestJobCard';
import { StartSortPanel } from '@/features/sorting/StartSortPanel';
import { useTheme } from '@/theme';

import { ComingSoon } from './ComingSoon';

/** Links to the file pages, which work before the area itself is built. */
function FileLinks({ links }: { links: { href: '/data-files' | '/check-files' | '/check-history'; title: string; about: string }[] }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md, padding: spacing.lg }}>
      {links.map((link) => (
        <Pressable key={link.href} accessibilityRole="button" accessibilityLabel={link.title} onPress={() => router.push(link.href)}>
          <Card>
            <AppText variant="title" weight="bold">
              {link.title}
            </AppText>
            <AppText color="textMuted">{link.about}</AppText>
          </Card>
        </Pressable>
      ))}
    </View>
  );
}

function Padded({ children }: { children: ReactNode }) {
  const { spacing } = useTheme();
  return <View style={{ padding: spacing.lg, paddingBottom: 0 }}>{children}</View>;
}

const DATA_FILES_LINK = {
  href: '/data-files',
  title: 'ملفات البيانات',
  about: 'اللوحات التي رصدها فريقك، والتي يبحث فيها الفرز.',
} as const;
const CHECK_HISTORY_LINK = {
  href: '/check-history',
  title: 'سجل التشييك',
  about: 'كل جلسة ولوحة فحصتها، مع التصدير والتعديل والتحويل إلى ملف بيانات.',
} as const;
const CHECK_FILES_LINK = {
  href: '/check-files',
  title: 'ملفات التشييك',
  about: 'قوائم البنوك للوحات المطلوبة، والمرجع النشط.',
} as const;

/** Two tabs (contract 8): start a sort, and the referral history. */
export function SortingArea() {
  const { colors, radius, spacing } = useTheme();
  const [tab, setTab] = useState<'sort' | 'history'>('sort');
  const tabs = [
    ['sort', 'الفرز'],
    ['history', 'سجل الإحالة'],
  ] as const;
  return (
    <View style={{ flex: 1 }}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.lg, paddingBottom: 0 }}>
        {tabs.map(([value, label]) => (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === value }}
            onPress={() => setTab(value)}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: spacing.sm,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: tab === value ? colors.primary : colors.border,
              backgroundColor: tab === value ? colors.primarySoft : colors.surface,
            }}
          >
            <AppText weight="bold" color={tab === value ? 'primary' : 'textMuted'}>
              {label}
            </AppText>
          </Pressable>
        ))}
      </View>
      {tab === 'sort' ? (
        <ScrollView keyboardShouldPersistTaps="handled">
          <Padded>
            <LatestJobCard />
          </Padded>
          <Padded>
            <StartSortPanel />
          </Padded>
          <FileLinks links={[DATA_FILES_LINK, CHECK_FILES_LINK]} />
        </ScrollView>
      ) : (
        <JobsHistory />
      )}
    </View>
  );
}

export const RecordingArea = () => (
  <PermissionGate needs="canRecord">
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
      <Padded>
        <RecordingPanel />
      </Padded>
    </ScrollView>
  </PermissionGate>
);

export const CheckArea = () => (
  <PermissionGate needs="canCheck">
    <ScrollView keyboardShouldPersistTaps="handled">
      <Padded>
        <LiveCheckPanel />
      </Padded>
      <Padded>
        <ManualCheckCard />
      </Padded>
      <FileLinks links={[CHECK_HISTORY_LINK, CHECK_FILES_LINK]} />
    </ScrollView>
  </PermissionGate>
);

export const MapsArea = () => <ComingSoon title="الخرائط" phase={10} about="أماكن اللوحات المطابقة على الخريطة." />;

export const TeamArea = () => (
  <ComingSoon title="الفريق" phase={12} about="أعضاء مجموعتك وصلاحياتهم وأجهزتهم واللوحات المطابقة." />
);

export const GroupsArea = () => <ComingSoon title="المجموعات" phase={13} about="إنشاء المجموعات وتعيين مشرفيها وحدود البيانات." />;
export const AdminsArea = () => <ComingSoon title="المشرفون" phase={13} about="حسابات المشرفين واشتراكاتهم وميزاتهم." />;
export const UsersArea = () => <ComingSoon title="المستخدمون" phase={13} about="حسابات الباحثين الميدانيين وصلاحياتهم ومجموعاتهم." />;

export const PAGES = {
  certificates: { title: 'شهادات التأجير', phase: 11, about: 'شهادات التأجير المستخرجة من Drive، مجمّعة في دفعات.' },
  guidelines: { title: 'الإرشادات', phase: 14, about: 'شرح خطوة بخطوة لكل ميزة في التطبيق.' },
  settings: { title: 'الإعدادات', phase: 14, about: 'المظهر، تجربة التنبيهات، الإشعارات وحالة الـ GPS.' },
  account: { title: 'النظام والحساب', phase: 13, about: 'أرقام النظام وحسابك.' },
  'member-locations': { title: 'مواقع الأعضاء', phase: 12, about: 'اطلب مواقع أعضاء فريقك في لحظة واحدة وشاهدها على الخريطة.' },
  'matched-plates': { title: 'اللوحات المطابقة للمجموعة', phase: 12, about: 'كل لوحة مطلوبة وجدها فريقك، مع مكانها ووقتها.' },
  'admin-overview': { title: 'المشرف والمجموعة', phase: 12, about: 'بياناتك ومجموعتك وعدد الأعضاء وحدود صلاحياتك.' },
} as const;

export type PageKey = keyof typeof PAGES;

export function PlaceholderPage({ page }: { page: PageKey }) {
  return <ComingSoon {...PAGES[page]} />;
}
