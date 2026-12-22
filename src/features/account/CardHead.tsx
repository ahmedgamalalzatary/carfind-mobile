import type { ReactNode } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme';

/** The head of a profile card: its mark, a quiet title, and a state at the end that drops under it when long. */
export function CardHead({ mark, title, trailing }: { mark: ReactNode; title: string; trailing?: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 }}>
        {mark}
        <AppText variant="label" weight="bold" color="textMuted" accessibilityRole="header" style={{ flexShrink: 1 }}>
          {title}
        </AppText>
      </View>
      {trailing}
    </View>
  );
}
