import { View } from 'react-native';

import { AppText } from '@/components/ui';
import { MAX_DIGITS, MAX_LETTERS, type ParsedPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

/** The plate as understood, one character to a cell: letters, a line, digits (the first app's plate boxes). */
export function PlateCells({ plate, valid, accessibilityLabel }: { plate: ParsedPlate; valid: boolean; accessibilityLabel?: string }) {
  const { colors, radius, spacing } = useTheme();
  const letters = Array.from(plate.letters).slice(0, MAX_LETTERS);
  const digits = Array.from(plate.digits).slice(0, MAX_DIGITS);

  const cell = (char: string | undefined, key: string) => (
    <View
      key={key}
      style={{
        flex: 1,
        height: 46,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.sm - 2,
        borderWidth: 1.5,
        borderColor: char ? (valid ? colors.primary : colors.textSubtle) : colors.border,
        backgroundColor: char && valid ? colors.primarySoft : colors.input,
      }}
    >
      <AppText variant="title" weight="heavy" color={char ? 'text' : 'textSubtle'}>
        {char ?? '·'}
      </AppText>
    </View>
  );

  const gap = spacing.xs + 1;
  return (
    <View
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        padding: spacing.sm,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.inset,
      }}
    >
      <View style={{ flex: MAX_LETTERS, flexDirection: 'row', gap }}>{Array.from({ length: MAX_LETTERS }, (_, i) => cell(letters[i], `l${i}`))}</View>
      <View style={{ width: 2, height: 34, borderRadius: 1, backgroundColor: colors.textSubtle }} />
      {/* Digits read left to right, against the Arabic row. */}
      <View style={{ flex: MAX_DIGITS, flexDirection: 'row-reverse', gap }}>{Array.from({ length: MAX_DIGITS }, (_, i) => cell(digits[i], `d${i}`))}</View>
    </View>
  );
}
