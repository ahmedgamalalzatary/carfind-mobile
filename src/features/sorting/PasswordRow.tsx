import type { Ref } from 'react';
import { Keyboard, View, type TextInputInstance } from 'react-native';

import { Button, TextField } from '@/components/ui';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

type Props = {
  ref?: Ref<TextInputInstance>;
  /** Which file the password is for; read out, not shown. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  onConfirm: () => void;
  error?: string | null;
  disabled?: boolean;
};

/** "كلمة المرور (إن وجدت)" with its dark green "تأكيد", for files locked in Excel. */
export function PasswordRow({ ref, label, value, onChange, onConfirm, error, disabled = false }: Props) {
  const { colors, spacing } = useTheme();
  const confirm = () => {
    tick.light();
    Keyboard.dismiss();
    onConfirm();
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
      <View style={{ flex: 1 }}>
        <TextField
          ref={ref}
          label={label}
          hideLabel
          placeholder="كلمة المرور (إن وجدت)"
          value={value}
          onChangeText={onChange}
          error={error}
          secure
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="done"
          onSubmitEditing={confirm}
          editable={!disabled}
        />
      </View>
      <Button
        label="تأكيد"
        accessibilityLabel={`تأكيد ${label}`}
        onPress={confirm}
        disabled={disabled}
        style={{ minHeight: 52, backgroundColor: colors.primaryText, borderColor: colors.primaryText }}
      />
    </View>
  );
}
