import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';

import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme';

const HALF = 36;
const HEIGHT = 30;

/** The first app's sun-and-moon switch: a knob slides between the light and dark look. */
export function ThemePill() {
  const { colors, radius, scheme, shadows } = useTheme();
  const setTheme = useSettings((s) => s.setThemePreference);
  const dark = scheme === 'dark';
  const [slide] = useState(() => new Animated.Value(dark ? 1 : 0));

  useEffect(() => {
    Animated.timing(slide, { toValue: dark ? 1 : 0, duration: 300, easing: Easing.out(Easing.back(1.2)), useNativeDriver: true }).start();
  }, [dark, slide]);

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel="الوضع الداكن"
      accessibilityState={{ checked: dark }}
      onPress={() => setTheme(dark ? 'light' : 'dark')}
      hitSlop={8}
      style={({ pressed }) => ({
        // The sun stays on the left and the moon on the right, whatever the language.
        direction: 'ltr',
        flexDirection: 'row',
        padding: 3,
        borderRadius: radius.pill,
        borderWidth: 1.5,
        borderColor: dark ? `${colors.primary}59` : colors.border,
        backgroundColor: dark ? colors.inset : colors.surfaceRaised,
        boxShadow: shadows.card,
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <Animated.View
        style={{
          position: 'absolute',
          top: 3,
          left: 3,
          width: HALF,
          height: HEIGHT,
          borderRadius: radius.pill,
          borderWidth: 1.2,
          borderColor: dark ? `${colors.primary}99` : colors.border,
          backgroundColor: dark ? colors.surfaceRaised : colors.surface,
          transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, HALF] }) }],
        }}
      />
      <Half icon="white-balance-sunny" color={dark ? colors.textSubtle : colors.warning} />
      <Half icon="weather-night" color={dark ? colors.primary : colors.textSubtle} />
    </Pressable>
  );
}

function Half({ icon, color }: { icon: 'weather-night' | 'white-balance-sunny'; color: string }) {
  return (
    <View style={{ width: HALF, height: HEIGHT, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialCommunityIcons name={icon} size={17} color={color} />
    </View>
  );
}
