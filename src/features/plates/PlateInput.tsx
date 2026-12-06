// Plate input (contract 16): free text ("أ ب ج 1234", "1234 أ ب ج", spoken words) or boxes (letters +
// digits). Always shows how the plate was understood before it is sent.
import { useState } from 'react';
import { View } from 'react-native';

import { Choices, Icon, PlateTag, TextField } from '@/components/ui';
import { formatPlate, MAX_DIGITS, MAX_LETTERS, parsePlate, plateError, type ParsedPlate } from '@/lib/plate';
import { useTheme } from '@/theme';

export type PlateValue = { plate: ParsedPlate; error: string | null };

type Mode = 'text' | 'boxes';

export function PlateInput({ onChange, label = 'رقم اللوحة', showErrors = false }: {
  onChange: (value: PlateValue) => void;
  label?: string;
  /** Show the problem under the field (after a submit attempt). */
  showErrors?: boolean;
}) {
  const { spacing } = useTheme();
  const [mode, setMode] = useState<Mode>('text');
  const [text, setText] = useState('');
  const [letters, setLetters] = useState('');
  const [digits, setDigits] = useState('');
  const [plate, setPlate] = useState<ParsedPlate>(() => parsePlate(''));

  const emit = (next: ParsedPlate) => {
    setPlate(next);
    onChange({ plate: next, error: plateError(next) });
  };

  const onText = (value: string) => {
    setText(value);
    emit(parsePlate(value));
  };

  const onBoxes = (nextLetters: string, nextDigits: string) => {
    const l = parsePlate(nextLetters).letters.slice(0, MAX_LETTERS);
    const d = parsePlate(nextDigits).digits.slice(0, MAX_DIGITS);
    setLetters(l);
    setDigits(d);
    emit({ letters: l, digits: d, unknown: '' });
  };

  const switchTo = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    if (next === 'boxes') onBoxes(plate.letters, plate.digits);
    else onText(formatPlate(plate));
  };

  const error = plateError(plate);
  const preview = formatPlate(plate);

  return (
    <View style={{ gap: spacing.sm }}>
      <Choices
        role="tab"
        options={[
          ['text', 'كتابة حرة'],
          ['boxes', 'مربعات'],
        ]}
        value={mode}
        onChange={switchTo}
      />

      {mode === 'text' ? (
        <TextField
          label={label}
          value={text}
          onChangeText={onText}
          placeholder="أ ب ج 1234"
          hint="اكتب الحروف والأرقام، أو انطقها بالكلمات: ألف باء جيم واحد اثنين"
          error={showErrors ? error : null}
          autoCorrect={false}
        />
      ) : (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 3 }}>
            <TextField
              label="حروف اللوحة"
              value={Array.from(letters).join(' ')}
              onChangeText={(v) => onBoxes(v, digits)}
              placeholder="أ ب ج"
              error={showErrors && error && !plate.letters ? error : null}
              autoCorrect={false}
            />
          </View>
          <View style={{ flex: 4 }}>
            <TextField
              label="أرقام اللوحة"
              value={digits}
              onChangeText={(v) => onBoxes(letters, v)}
              placeholder="1234"
              keyboardType="number-pad"
              maxLength={MAX_DIGITS}
              ltr
              error={showErrors && error && plate.letters ? error : null}
            />
          </View>
        </View>
      )}

      {preview ? (
        // The plate as understood, drawn like a plate: what will be sent.
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Icon name={error ? 'card-bulleted-off-outline' : 'card-text-outline'} color={error ? 'textSubtle' : 'primary'} size={22} />
          <PlateTag plate={preview} dim={Boolean(error)} accessibilityLabel={`اللوحة: ${preview}`} />
        </View>
      ) : null}
    </View>
  );
}
