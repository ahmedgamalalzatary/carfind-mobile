// The check files on a page of their own, opened from sorting (contract 8.2).
import { useState } from 'react';
import { ScrollView } from 'react-native';

import { ThemedRefreshControl } from '@/components/ui';
import { useTheme } from '@/theme';

import { CheckFilesPanel } from './CheckFilesPanel';
import { useCheckFiles } from './queries';

export function CheckFilesScreen() {
  const { spacing } = useTheme();
  const files = useCheckFiles();
  const [pulling, setPulling] = useState(false);
  const pull = () => {
    setPulling(true);
    void files.refetch().finally(() => setPulling(false));
  };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl }}
      refreshControl={<ThemedRefreshControl refreshing={pulling} onRefresh={pull} />}
    >
      <CheckFilesPanel />
    </ScrollView>
  );
}
