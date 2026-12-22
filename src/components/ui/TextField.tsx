import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';
import type { IconName } from './Icon';

export type TextFieldProps = Omit<TextInputProps, 'style' | 'secureTextEntry'> & {
  ref?: Ref<TextInputInstance>;
  label: string;
  /** The label is read out but not drawn; the placeholder says what to type. */
  hideLabel?: boolean;
  hint?: string;
  /** Replaces the hint and marks the field invalid. */
  error?: string | null;
  /** A password field with a show/hide switch. */
  secure?: boolean;
  /** Keeps text left-to-right (emails, numbers, URLs) inside the Arabic layout. */
  ltr?: boolean;
  /** An icon at the start of the box (envelope for email, lock for password). */
  icon?: IconName;
  /** At the end of the box: a clear button. */
  trailing?: ReactNode;
  /** A tall box for a message, written from its top. */
  boxHeight?: number;
};

export function TextField({ label, hideLabel = false, hint, error, secure = false, ltr = false, editable = true, icon, trailing, boxHeight, ...input }: TextFieldProps) {
  const { colors, radius, spacing, type, fontFamily, touchTarget } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);

  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;
  const iconColor = error ? colors.danger : focused ? colors.primary : colors.textSubtle;

  return (
    <View style={{ gap: spacing.xs }}>
      {hideLabel ? null : (
        <AppText variant="label" weight="semibold" color="textMuted">
          {label}
        </AppText>
      )}
      <View
        style={[
          styles.box,
          {
            borderColor,
            borderWidth: focused || error ? 1.8 : 1,
            borderRadius: radius.md,
            backgroundColor: editable ? colors.input : colors.surfaceRaised,
            minHeight: touchTarget + 4,
            paddingHorizontal: spacing.md,
            gap: spacing.sm,
            boxShadow: focused && !error ? `0px 0px 0px 3px ${colors.primarySoft}` : undefined,
          },
        ]}
      >
        {icon ? <MaterialCommunityIcons name={icon} size={20} color={iconColor} /> : null}
        <TextInput
          {...input}
          editable={editable}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          secureTextEntry={secure && hidden}
          placeholderTextColor={colors.textSubtle}
          selectionColor={colors.primary}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[
            styles.input,
            type.body,
            {
              fontFamily,
              color: editable ? colors.text : colors.textMuted,
              writingDirection: ltr ? 'ltr' : 'rtl',
              textAlign: ltr ? 'left' : 'right',
            },
            boxHeight ? { minHeight: boxHeight, textAlignVertical: 'top' } : null,
          ]}
        />
        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'إظهار كلمة المرور' : 'إخفاء كلمة المرور'}
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
          >
            <MaterialCommunityIcons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
        {trailing}
      </View>
      {error ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" color="textMuted">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, paddingVertical: 10 },
});
