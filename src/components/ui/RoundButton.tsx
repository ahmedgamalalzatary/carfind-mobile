import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';
import type { IconName } from './Icon';

export type RoundButtonProps = {
  label: string;
  icon: IconName;
  onPress?: () => void;
  tone?: 'primary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  /** Diameter of the circle. */
  size?: number;
};

/**
 * The big round action of a field screen (start recording, start listening, stop), as in the first
 * app: an icon in a glowing circle with its label under it. Disabled, it turns grey and says why.
 */
export function RoundButton({ label, icon, onPress, tone = 'primary', disabled = false, loading = false, size = 112 }: RoundButtonProps) {
  const { colors, spacing } = useTheme();
  const inactive = disabled || loading;
  const fill = inactive ? colors.surfaceRaised : tone === 'danger' ? colors.danger : colors.primary;
  const halo = tone === 'danger' ? colors.dangerSoft : colors.primarySoft;
  const ink = inactive ? colors.textSubtle : colors.textOnPrimary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => ({ alignItems: 'center', gap: spacing.sm, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <View
        style={{
          width: size + 20,
          height: size + 20,
          borderRadius: (size + 20) / 2,
          backgroundColor: inactive ? 'transparent' : halo,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: fill,
            borderWidth: inactive ? 1.5 : 0,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: inactive ? undefined : `0px 8px 24px 0px ${tone === 'danger' ? `${colors.danger}55` : `${colors.primary}55`}`,
          }}
        >
          {loading ? <ActivityIndicator color={ink} size="large" /> : <MaterialCommunityIcons name={icon} size={Math.round(size * 0.38)} color={ink} />}
        </View>
      </View>
      <AppText weight="bold" align="center" color={inactive ? 'textMuted' : tone === 'danger' ? 'danger' : 'primary'}>
        {label}
      </AppText>
    </Pressable>
  );
}
