// What goes with a DataTable: the first app's zoom control and the small icons inside its cells.
import { Pressable, View } from 'react-native';

import { tick } from '@/lib/haptics';
import { useTheme, type Tone } from '@/theme';

import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import type { CellLook } from './Table';

const ZOOM = { min: 50, max: 200, step: 10 };

/** "+ 100% −": how large the table is drawn, in percent. */
export function ZoomPill({ zoom, onZoom }: { zoom: number; onZoom: (zoom: number) => void }) {
  const { colors, radius } = useTheme();
  const step = (icon: IconName, label: string, by: number) => {
    const next = Math.min(ZOOM.max, Math.max(ZOOM.min, zoom + by));
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: next === zoom }}
        disabled={next === zoom}
        hitSlop={4}
        onPress={() => {
          tick.light();
          onZoom(next);
        }}
        style={({ pressed }) => ({ width: 38, height: 40, alignItems: 'center', justifyContent: 'center', opacity: next === zoom ? 0.35 : pressed ? 0.6 : 1 })}
      >
        <Icon name={icon} size={18} />
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceRaised }}>
      {step('plus', 'تكبير الجدول', ZOOM.step)}
      <AppText variant="label" weight="bold" color="info" align="center" style={{ minWidth: 46 }}>
        {`${zoom}%`}
      </AppText>
      {step('minus', 'تصغير الجدول', -ZOOM.step)}
    </View>
  );
}

/** A small icon inside a cell; it shrinks and grows with the table. */
export function CellButton({ look, icon, tone, label, onPress, onLongPress }: { look: CellLook; icon: IconName; tone: Tone; label: string; onPress: () => void; onLongPress?: () => void }) {
  const size = Math.round(32 * look.zoom);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tick.selection();
        onPress();
      }}
      onLongPress={onLongPress}
      style={({ pressed }) => ({ width: size, height: size, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}
    >
      <Icon name={icon} size={Math.round(18 * look.zoom)} color={tone === 'neutral' ? 'textMuted' : tone} palette={look.colors} />
    </Pressable>
  );
}
