import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { useTheme } from '@/theme';

export type SearchBoxProps = {
  /** Called after typing pauses, with the trimmed text. */
  onSearch: (text: string) => void;
  placeholder?: string;
  initialValue?: string;
  delayMs?: number;
  ltr?: boolean;
};

/** A search field that waits for the user to pause before searching, with a clear button. */
export function SearchBox({ onSearch, placeholder = 'بحث', initialValue = '', delayMs = 400, ltr = false }: SearchBoxProps) {
  const { colors, radius, spacing, type, fontFamily, touchTarget } = useTheme();
  const [text, setText] = useState(initialValue);
  const latest = useRef(onSearch);
  useEffect(() => {
    latest.current = onSearch;
  }, [onSearch]);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = setTimeout(() => latest.current(text.trim()), delayMs);
    return () => clearTimeout(timer);
  }, [text, delayMs]);

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: colors.border,
        borderRadius: radius.md,
        backgroundColor: colors.input,
        minHeight: touchTarget + 4,
        paddingHorizontal: spacing.md,
        gap: spacing.sm,
      }}
    >
      <MaterialCommunityIcons name="magnify" size={22} color={colors.textSubtle} />
      <TextInput
        accessibilityLabel={placeholder}
        accessibilityRole="search"
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSubtle}
        selectionColor={colors.primary}
        returnKeyType="search"
        onSubmitEditing={() => latest.current(text.trim())}
        autoCorrect={false}
        style={[
          type.body,
          { flex: 1, fontFamily, color: colors.text, textAlign: ltr ? 'left' : 'right', writingDirection: ltr ? 'ltr' : 'rtl' },
        ]}
      />
      {text ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="مسح البحث"
          hitSlop={12}
          onPress={() => {
            setText('');
            latest.current('');
          }}
        >
          <MaterialCommunityIcons name="close-circle" size={20} color={colors.textSubtle} />
        </Pressable>
      ) : null}
    </View>
  );
}
