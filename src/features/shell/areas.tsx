// The work areas of the shells. Areas behind a permission explain themselves when it is off.
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { Choices, SelectRow } from '@/components/ui';
import { PermissionGate } from '@/features/account/PermissionGate';
import { ManualCheckCard } from '@/features/checks/ManualCheckCard';
import { LiveCheckPanel } from '@/features/live/LiveCheckPanel';
import { MapsScreen } from '@/features/maps/MapsScreen';
import { RecordingPanel } from '@/features/recording/RecordingPanel';
import { JobsHistory } from '@/features/sorting/JobsHistory';
import { LatestJobCard } from '@/features/sorting/LatestJobCard';
import { StartSortPanel } from '@/features/sorting/StartSortPanel';
import { useTheme } from '@/theme';

const LINK_ICONS = {
  '/data-files': { icon: 'database-outline', tone: 'info' },
  '/check-files': { icon: 'file-check-outline', tone: 'teal' },
  '/check-history': { icon: 'history', tone: 'violet' },
} as const;

/** Links to the file pages, which work before the area itself is built. */
function FileLinks({ links }: { links: { href: '/data-files' | '/check-files' | '/check-history'; title: string; about: string }[] }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md, padding: spacing.lg }}>
      {links.map((link) => (
        <SelectRow
          key={link.href}
          role="button"
          label={link.title}
          subtitle={link.about}
          icon={LINK_ICONS[link.href].icon}
          tone={LINK_ICONS[link.href].tone}
          selected={false}
          onPress={() => router.push(link.href)}
        />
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
  const { spacing } = useTheme();
  const [tab, setTab] = useState<'sort' | 'history'>('sort');
  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: spacing.lg, paddingBottom: 0 }}>
        <Choices
          role="tab"
          options={[
            ['sort', 'الفرز', 'layers'],
            ['history', 'سجل الإحالة', 'history'],
          ]}
          value={tab}
          onChange={setTab}
        />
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

export const MapsArea = MapsScreen;
