import { View } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';

export type PlateTagProps = {
  /** The plate as shown to people (formatPlate). */
  plate: string;
  /** Wanted (danger), clean (success), or plain. */
  tone?: 'default' | 'danger' | 'success';
  size?: 'md' | 'lg';
  /** Greyed: not a valid plate yet. */
  dim?: boolean;
  accessibilityLabel?: string;
};

/** A plate drawn like a plate: a framed box with heavy, spaced characters. */
export function PlateTag({ plate, tone = 'default', size = 'md', dim = false, accessibilityLabel }: PlateTagProps) {
  const { colors, radius, spacing } = useTheme();
  const edge = dim ? colors.border : tone === 'default' ? colors.text : colors[tone];
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        borderWidth: 2,
        borderColor: edge,
        borderRadius: radius.sm,
        backgroundColor: tone === 'default' || dim ? colors.surface : tone === 'danger' ? colors.dangerSoft : colors.successSoft,
        paddingHorizontal: size === 'lg' ? spacing.lg : spacing.md,
        paddingVertical: size === 'lg' ? spacing.xs : spacing.xxs,
      }}
    >
      <AppText
        accessibilityLabel={accessibilityLabel}
        variant={size === 'lg' ? 'headline' : 'title'}
        weight="heavy"
        color={dim ? 'textMuted' : 'text'}
        style={{ letterSpacing: 1.5 }}
      >
        {plate}
      </AppText>
    </View>
  );
}
