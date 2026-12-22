import { useEffect, useState } from 'react';
import { Animated, I18nManager, Platform, Pressable, Switch } from 'react-native';

import { useTheme } from '@/theme';

const WIDTH = 46;
const HEIGHT = 28;
const KNOB = 20;
const BORDER = 1.5;
const EDGE = (HEIGHT - KNOB) / 2 - BORDER;
const TRAVEL = WIDTH - KNOB - 2 * (EDGE + BORDER);

type Props = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
};

/**
 * The first app's on/off switch: the phone's own on iOS, and on Android a wide track that holds its knob
 * (React Native's Android switch is the old small one, with the knob hanging out of the track).
 */
export function Toggle({ value, onValueChange, accessibilityLabel, disabled }: Props) {
  const { colors } = useTheme();
  if (Platform.OS !== 'android') {
    return (
      <Switch
        accessibilityLabel={accessibilityLabel}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: colors.primary, false: colors.border }}
        ios_backgroundColor={colors.border}
      />
    );
  }
  return <AndroidToggle value={value} onValueChange={onValueChange} accessibilityLabel={accessibilityLabel} disabled={disabled} />;
}

function AndroidToggle({ value, onValueChange, accessibilityLabel, disabled }: Props) {
  const { colors } = useTheme();
  const [slide] = useState(() => new Animated.Value(value ? 1 : 0));

  useEffect(() => {
    Animated.timing(slide, { toValue: value ? 1 : 0, duration: 180, useNativeDriver: true }).start();
  }, [value, slide]);

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      hitSlop={10}
      style={{
        width: WIDTH,
        height: HEIGHT,
        borderRadius: HEIGHT / 2,
        borderWidth: BORDER,
        borderColor: value ? colors.primary : colors.textSubtle,
        backgroundColor: value ? colors.primary : colors.surfaceRaised,
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <Animated.View
        style={{
          position: 'absolute',
          top: EDGE,
          start: EDGE,
          width: KNOB,
          height: KNOB,
          borderRadius: KNOB / 2,
          backgroundColor: value ? colors.surface : colors.textSubtle,
          transform: [
            { translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, I18nManager.isRTL ? -TRAVEL : TRAVEL] }) },
            { scale: slide.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }) },
          ],
        }}
      />
    </Pressable>
  );
}
