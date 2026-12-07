import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable } from 'react-native';

import type { IconName } from '@/components/ui';
import { useTheme } from '@/theme';

/** A square button floating on the map: my location, zoom, show all. */
export function MapButton({ icon, label, onPress, disabled = false }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const { colors, radius, shadows } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: pressed ? colors.primarySoft : colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: shadows.float,
      })}
    >
      <MaterialCommunityIcons name={icon} size={24} color={disabled ? colors.textSubtle : colors.primary} />
    </Pressable>
  );
}
