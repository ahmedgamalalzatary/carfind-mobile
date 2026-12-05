import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

const ALL_EDGES: Edge[] = ['top', 'bottom', 'left', 'right'];

/**
 * A full screen with the theme background and safe-area padding; scrolls unless told not to. Under a
 * header (the shell), pass edges without 'top'.
 */
export function Screen({ children, scroll = true, edges = ALL_EDGES }: { children: ReactNode; scroll?: boolean; edges?: Edge[] }) {
  const { colors, spacing } = useTheme();
  const content = { padding: spacing.lg, gap: spacing.lg };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, content]}>{children}</View>
      )}
    </SafeAreaView>
  );
}
