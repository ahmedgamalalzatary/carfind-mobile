import { Pressable, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

type Action = { icon: IconName; label: string; onPress: () => void; disabled?: boolean };

/** Square buttons floating on the map (my location, show all); several in one box for zoom in and out. */
export function MapButtons({ actions, tone = 'text' }: { actions: Action[]; tone?: 'text' | 'primary' | 'info' }) {
  const { colors, radius, shadows } = useTheme();
  return (
    <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, boxShadow: shadows.float, overflow: 'hidden' }}>
      {actions.map(({ icon, label, onPress, disabled = false }, i) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => {
            tick.light();
            onPress();
          }}
          style={({ pressed }) => ({
            width: 48,
            height: 48,
            alignItems: 'center',
            justifyContent: 'center',
            borderTopWidth: i ? 1 : 0,
            borderTopColor: colors.border,
            backgroundColor: pressed ? colors.primarySoft : undefined,
          })}
        >
          <Icon name={icon} size={24} color={disabled ? 'textSubtle' : tone} />
        </Pressable>
      ))}
    </View>
  );
}
