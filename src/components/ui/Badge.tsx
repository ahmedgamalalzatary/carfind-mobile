import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View } from 'react-native';

import { toneColors, toneInk, useTheme, type Tone } from '@/theme';

import { AppText } from './AppText';
import type { IconName } from './Icon';

export type BadgeTone = 'default' | Exclude<Tone, 'neutral'>;

/** A small tinted chip on a card: status, role, permission, count. */
export function Badge({ text, tone = 'default', icon }: { text: string; tone?: BadgeTone; icon?: IconName }) {
  const { colors, radius, spacing } = useTheme();
  const { strong, soft } = toneColors(colors, tone === 'default' ? 'neutral' : tone);
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.sm + 2,
        paddingVertical: spacing.xxs,
        borderRadius: radius.pill,
        backgroundColor: soft,
        borderWidth: 1,
        // The tone at about a third, so the edge reads as a tint of the text.
        borderColor: tone === 'default' ? colors.border : `${strong}55`,
      }}
    >
      {icon ? <MaterialCommunityIcons name={icon} size={13} color={strong} /> : null}
      <AppText variant="caption" weight="semibold" style={{ color: tone === 'default' ? strong : toneInk(colors, tone) }}>
        {text}
      </AppText>
    </View>
  );
}
