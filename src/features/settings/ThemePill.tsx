import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme';

/** The first app's sun-and-moon switch: one tap between the light and dark look. */
export function ThemePill() {
  const { colors, radius, scheme } = useTheme();
  const setTheme = useSettings((s) => s.setThemePreference);
  const dark = scheme === 'dark';
  const half = (icon: 'weather-night' | 'white-balance-sunny', on: boolean) => (
    <View
      style={{
        width: 36,
        height: 32,
        borderRadius: radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on ? colors.primarySoft : 'transparent',
        borderWidth: on ? 1.5 : 0,
        borderColor: colors.primary,
      }}
    >
      <MaterialCommunityIcons name={icon} size={18} color={on ? colors.primary : colors.textSubtle} />
    </View>
  );
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel="الوضع الداكن"
      accessibilityState={{ checked: dark }}
      onPress={() => setTheme(dark ? 'light' : 'dark')}
      hitSlop={8}
      style={{
        flexDirection: 'row',
        padding: 4,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
    >
      {half('weather-night', dark)}
      {half('white-balance-sunny', !dark)}
    </Pressable>
  );
}
