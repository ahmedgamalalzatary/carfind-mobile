import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme';

/** A screen that exists in the shell but is built in a later phase. */
export function ComingSoon({ title, phase, about }: { title: string; phase: number; about: string }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md }}>
      <MaterialCommunityIcons name="progress-wrench" size={48} color={colors.primary} />
      <AppText variant="title" weight="bold" align="center">
        {title}
      </AppText>
      <AppText color="textMuted" align="center">
        {about}
      </AppText>
      <AppText variant="label" color="textMuted" align="center">{`تُبنى في المرحلة ${phase}.`}</AppText>
    </View>
  );
}
