// Plate input (contract 16): the first app's boxes, three letters and four digits. Two text inputs lie over
// the two groups, so each brings its own keyboard: letters, then numbers once they are full; erasing past
// the first digit goes back. A whole plate pasted or spoken into either group fills both.
import { useRef, useState, type Ref } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { AppText, Icon } from '@/components/ui';
import { tick } from '@/lib/haptics';
import { fillBoxes, MAX_DIGITS, MAX_LETTERS, plateError, type ParsedPlate, type PlateBoxes } from '@/lib/plate';
import { useTheme } from '@/theme';

export type PlateValue = { plate: ParsedPlate; error: string | null };

type Group = 'letters' | 'digits';

const EMPTY: PlateBoxes = { letters: '', digits: '' };

export function PlateInput({ onChange, onComplete, onSubmit, showErrors = false, autoFocus = false, disabled = false }: {
  onChange: (value: PlateValue) => void;
  /** All seven boxes just became full. */
  onComplete?: (value: PlateValue) => void;
  /** "Done" on the number keyboard. */
  onSubmit?: () => void;
  /** Show the problem under the boxes (after a submit attempt). */
  showErrors?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
}) {
  const { colors, radius, spacing } = useTheme();
  const [boxes, setBoxes] = useState(EMPTY);
  const letters = useRef<TextInputInstance>(null);
  const digits = useRef<TextInputInstance>(null);

  const isFull = (b: PlateBoxes) => b.letters.length === MAX_LETTERS && b.digits.length === MAX_DIGITS;

  const update = (next: PlateBoxes) => {
    setBoxes(next);
    const plate = { ...next, unknown: '' };
    const value = { plate, error: plateError(plate) };
    onChange(value);
    return value;
  };

  const type = (group: Group, text: string) => {
    const next = fillBoxes(boxes, group, text);
    if (next.letters === boxes.letters && next.digits === boxes.digits) return;
    tick.selection();
    const value = update(next);
    if (isFull(next) && !isFull(boxes)) {
      digits.current?.blur();
      letters.current?.blur();
      onComplete?.(value);
    } else if (group === 'letters' && next.letters.length === MAX_LETTERS && next.letters !== boxes.letters) {
      digits.current?.focus();
    }
  };

  const error = plateError({ ...boxes, unknown: '' });
  const wrong = showErrors && Boolean(error);

  return (
    <View style={{ gap: spacing.xs, opacity: disabled ? 0.45 : 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 24 }}>
        <AppText variant="caption" weight="bold" color="textMuted" align="center" style={{ flex: MAX_LETTERS }}>
          {`الحروف (${MAX_LETTERS})`}
        </AppText>
        <AppText variant="caption" weight="bold" color="textMuted" align="center" style={{ flex: MAX_DIGITS }}>
          {`الأرقام (${MAX_DIGITS})`}
        </AppText>
        {boxes.letters || boxes.digits ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="مسح اللوحة"
            hitSlop={12}
            onPress={() => {
              update(EMPTY);
              letters.current?.focus();
            }}
            style={{ position: 'absolute', end: 0 }}
          >
            <Icon name="close-circle" color="textSubtle" />
          </Pressable>
        ) : null}
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.sm,
          borderRadius: radius.md,
          borderWidth: 1.2,
          borderColor: wrong ? colors.danger : colors.border,
          backgroundColor: colors.surfaceRaised,
        }}
      >
        <BoxGroup
          ref={letters}
          size={MAX_LETTERS}
          value={boxes.letters}
          accessibilityLabel="حروف اللوحة"
          autoFocus={autoFocus}
          editable={!disabled}
          submitBehavior="submit"
          onSubmitEditing={() => digits.current?.focus()}
          onChangeText={(value) => type('letters', value)}
        />
        <View style={{ width: 2, height: 36, borderRadius: 1, backgroundColor: colors.textSubtle }} />
        <BoxGroup
          ref={digits}
          size={MAX_DIGITS}
          value={boxes.digits}
          leftToRight
          accessibilityLabel="أرقام اللوحة"
          editable={!disabled}
          keyboardType="number-pad"
          returnKeyType="done"
          onSubmitEditing={onSubmit}
          onChangeText={(value) => type('digits', value)}
          onKeyPress={({ nativeEvent }) => {
            if (nativeEvent.key !== 'Backspace' || boxes.digits || !boxes.letters) return;
            update({ ...boxes, letters: boxes.letters.slice(0, -1) });
            letters.current?.focus();
          }}
        />
      </View>
      {wrong ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

/** One group of boxes under its text input: the input is typed into and never seen, the boxes show its text. */
function BoxGroup({
  ref,
  size,
  value,
  leftToRight = false,
  ...input
}: TextInputProps & { ref: Ref<TextInputInstance>; size: number; value: string; /** Digits, against the Arabic row. */ leftToRight?: boolean }) {
  const { colors, radius, spacing } = useTheme();
  const [focused, setFocused] = useState(false);
  const chars = Array.from(value);
  return (
    <View style={{ flex: size, flexDirection: leftToRight ? 'row-reverse' : 'row', gap: spacing.xs }}>
      {Array.from({ length: size }, (_, i) => {
        const active = focused && i === Math.min(chars.length, size - 1);
        return (
          <View
            key={i}
            style={{
              flex: 1,
              height: 50,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.sm,
              borderWidth: active ? 2 : 1.2,
              borderColor: active ? colors.primary : colors.border,
              backgroundColor: colors.input,
            }}
          >
            <AppText variant="title" weight="heavy" color={chars[i] ? 'text' : 'textSubtle'}>
              {chars[i] ?? '·'}
            </AppText>
          </View>
        );
      })}
      <TextInput
        {...input}
        ref={ref}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCorrect={false}
        autoComplete="off"
        caretHidden
        selection={{ start: value.length, end: value.length }}
        // Not 'transparent': Android draws that text in its own colour, over the boxes.
        style={[StyleSheet.absoluteFill, { color: '#00000001', backgroundColor: 'transparent' }]}
      />
    </View>
  );
}
