import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme, type ColorTokens } from '@/theme';

import { AppText } from './AppText';
import type { IconName } from './Icon';

/** quiet: grey text only, the first app's "cancel" in popups. warning: amber, the confirm of a warning popup. teal: saving an edit. violet: giving someone a role. */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerOutline' | 'warning' | 'teal' | 'violet' | 'quiet';

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  /** An icon before the label. */
  icon?: IconName;
  disabled?: boolean;
  /** Shows a spinner and blocks presses while an action runs. */
  loading?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
  /** When the visible label is not enough on its own (e.g. one button per row). */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

type Look = { background: string; pressed: string; border: string; text: keyof ColorTokens };

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  disabled = false,
  loading = false,
  fullWidth = false,
  accessibilityHint,
  accessibilityLabel,
  style,
}: ButtonProps) {
  const { colors, radius, spacing, shadows, touchTarget } = useTheme();
  const inactive = disabled || loading;
  const small = size === 'sm';

  // Secondary is the first app's outlined button: a green edge on the surface.
  const looks: Record<ButtonVariant, Look> = {
    primary: { background: colors.primary, pressed: colors.primaryPressed, border: colors.primary, text: 'textOnPrimary' },
    secondary: { background: colors.surface, pressed: colors.primarySoft, border: colors.primary, text: 'primary' },
    ghost: { background: 'transparent', pressed: colors.primarySoft, border: 'transparent', text: 'primary' },
    danger: { background: colors.danger, pressed: colors.danger, border: colors.danger, text: 'textOnPrimary' },
    dangerOutline: { background: 'transparent', pressed: colors.dangerSoft, border: `${colors.danger}66`, text: 'danger' },
    warning: { background: colors.warning, pressed: colors.warning, border: colors.warning, text: 'textOnPrimary' },
    teal: { background: colors.teal, pressed: colors.teal, border: colors.teal, text: 'textOnPrimary' },
    violet: { background: colors.violet, pressed: colors.violet, border: colors.violet, text: 'textOnPrimary' },
    quiet: { background: 'transparent', pressed: colors.surfaceRaised, border: 'transparent', text: 'textMuted' },
  };
  const look = looks[variant];
  const solid = variant === 'danger' || variant === 'warning' || variant === 'teal' || variant === 'violet';
  const raised = (variant === 'primary' || solid) && !inactive && !small;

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
          minHeight: small ? 40 : touchTarget + 2,
          paddingHorizontal: small ? spacing.md : spacing.xl,
          borderRadius: small ? radius.sm : radius.md,
          borderWidth: variant === 'secondary' ? 1.5 : 1,
          backgroundColor: pressed ? look.pressed : look.background,
          borderColor: look.border,
          opacity: inactive ? 0.5 : pressed && solid ? 0.85 : 1,
          alignSelf: fullWidth ? 'stretch' : 'auto',
          boxShadow: raised ? shadows.float : undefined,
        },
        style,
      ]}
    >
      <View style={[styles.row, { gap: spacing.sm }]}>
        {loading ? (
          <ActivityIndicator size="small" color={colors[look.text]} />
        ) : icon ? (
          <MaterialCommunityIcons name={icon} size={small ? 16 : 20} color={colors[look.text]} />
        ) : null}
        <AppText variant={small ? 'label' : 'body'} weight="bold" color={look.text}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
});
