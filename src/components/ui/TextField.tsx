import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';

export type TextFieldProps = Omit<TextInputProps, 'style' | 'secureTextEntry'> & {
  label: string;
  hint?: string;
  /** Replaces the hint and marks the field invalid. */
  error?: string | null;
  /** A password field with a show/hide switch. */
  secure?: boolean;
  /** Keeps text left-to-right (emails, numbers, URLs) inside the Arabic layout. */
  ltr?: boolean;
};

export function TextField({ label, hint, error, secure = false, ltr = false, editable = true, ...input }: TextFieldProps) {
  const { colors, radius, spacing, type, fontFamily, touchTarget } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);

  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;

  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="label" color="textMuted">
        {label}
      </AppText>
      <View
        style={[
          styles.box,
          {
            borderColor,
            borderRadius: radius.md,
            backgroundColor: editable ? colors.surface : colors.background,
            minHeight: touchTarget,
            paddingHorizontal: spacing.md,
          },
        ]}
      >
        <TextInput
          {...input}
          editable={editable}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          secureTextEntry={secure && hidden}
          placeholderTextColor={colors.textMuted}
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
              color: colors.text,
              writingDirection: ltr ? 'ltr' : 'rtl',
              textAlign: ltr ? 'left' : 'right',
            },
          ]}
        />
        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'إظهار كلمة المرور' : 'إخفاء كلمة المرور'}
            onPress={() => setHidden((h) => !h)}
            hitSlop={8}
            style={{ paddingHorizontal: spacing.xs }}
          >
            <AppText variant="label" color="primary">
              {hidden ? 'إظهار' : 'إخفاء'}
            </AppText>
          </Pressable>
        ) : null}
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
  box: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5 },
  input: { flex: 1, paddingVertical: 10 },
});
