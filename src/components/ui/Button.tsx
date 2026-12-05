import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  disabled?: boolean;
  /** Shows a spinner and blocks presses while an action runs. */
  loading?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
  /** When the visible label is not enough on its own (e.g. one button per row). */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  fullWidth = false,
  accessibilityHint,
  accessibilityLabel,
  style,
}: ButtonProps) {
  const { colors, radius, spacing, touchTarget } = useTheme();
  const inactive = disabled || loading;

  const looks = {
    primary: { background: colors.primary, pressed: colors.primaryPressed, text: 'textOnPrimary', border: colors.primary },
    secondary: { background: colors.surface, pressed: colors.primarySoft, text: 'primary', border: colors.border },
    ghost: { background: 'transparent', pressed: colors.primarySoft, text: 'primary', border: 'transparent' },
    danger: { background: colors.danger, pressed: colors.danger, text: 'textOnPrimary', border: colors.danger },
  } as const;
  const look = looks[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: size === 'sm' ? 40 : touchTarget,
          paddingHorizontal: size === 'sm' ? spacing.md : spacing.xl,
          borderRadius: radius.md,
          backgroundColor: pressed ? look.pressed : look.background,
          borderColor: look.border,
          opacity: inactive ? 0.55 : 1,
          alignSelf: fullWidth ? 'stretch' : 'auto',
        },
        style,
      ]}
    >
      <View style={[styles.row, { gap: spacing.sm }]}>
        {loading ? <ActivityIndicator size="small" color={colors[look.text]} /> : null}
        <AppText variant={size === 'sm' ? 'label' : 'body'} weight="bold" color={look.text}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
