import { useEffect, useState } from 'react';
import { PanResponder, View } from 'react-native';

import { Icon } from '@/components/ui';
import { tick } from '@/lib/haptics';
import { Latest } from '@/lib/latest';
import { useTheme } from '@/theme';

type Drag = {
  onStart: () => void;
  onMove: (dy: number) => void;
  /** null: the drag was taken away, nothing moves. */
  onEnd: (dy: number | null) => void;
};

/**
 * The "=" at the end of a card: hold it and drag to change the order. The page behind does not scroll
 * meanwhile. Screen readers get "up" and "down" on it instead.
 */
export function DragHandle({ label, onStep, disabled = false, ...drag }: Drag & { label: string; onStep: (step: -1 | 1) => void; disabled?: boolean }) {
  const { colors, radius } = useTheme();
  // The responder lives as long as the card; it reads the newest callbacks through this.
  const [latest] = useState(() => new Latest<Drag & { disabled: boolean }>({ ...drag, disabled }));
  useEffect(() => latest.set({ ...drag, disabled }));
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => !latest.get().disabled,
      onMoveShouldSetPanResponder: () => !latest.get().disabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        tick.medium();
        latest.get().onStart();
      },
      onPanResponderMove: (_event, gesture) => latest.get().onMove(gesture.dy),
      onPanResponderRelease: (_event, gesture) => latest.get().onEnd(gesture.dy),
      onPanResponderTerminate: () => latest.get().onEnd(null),
    }),
  );

  return (
    <View
      {...responder.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityHint="اسحب لتغيير ترتيب أولوية الفرز"
      accessibilityState={{ disabled }}
      accessibilityActions={[
        { name: 'increment', label: 'أعلى' },
        { name: 'decrement', label: 'أسفل' },
      ]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (!disabled) onStep(nativeEvent.actionName === 'increment' ? -1 : 1);
      }}
      hitSlop={8}
      style={{
        width: 38,
        height: 42,
        borderRadius: radius.sm,
        backgroundColor: colors.surfaceRaised,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Icon name="drag-horizontal-variant" size={24} color="primary" />
    </View>
  );
}
