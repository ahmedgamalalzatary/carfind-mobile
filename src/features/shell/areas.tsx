// The work areas of the shells. Areas behind a permission explain themselves when it is off.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { SelectRow } from '@/components/ui';
import { PermissionGate } from '@/features/account/PermissionGate';
import { ManualCheckCard } from '@/features/checks/ManualCheckCard';
import { LiveCheckPanel } from '@/features/live/LiveCheckPanel';
import { MapsScreen } from '@/features/maps/MapsScreen';
import { RecordingPanel } from '@/features/recording/RecordingPanel';
import { SortingPage } from '@/features/sorting/SortingPage';
import { useTheme } from '@/theme';

const LINK_ICONS = {
  '/check-files': { icon: 'file-check-outline', tone: 'teal' },
  '/check-history': { icon: 'history', tone: 'violet' },
} as const;

/** Links to the file pages, which work before the area itself is built. */
function FileLinks({ links }: { links: { href: '/check-files' | '/check-history'; title: string; about: string }[] }) {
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

export const SortingArea = SortingPage;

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
