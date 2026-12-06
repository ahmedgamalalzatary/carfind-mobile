import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';

export type ProgressBarProps = {
  label: string;
  /** 0 to 1. */
  fraction: number;
  /** Extra line under the bar, e.g. `12 م.ب من 50 م.ب`. */
  detail?: string;
  onCancel?: () => void;
};

/** Progress of a long action (uploads, downloads), with cancel (contract 0). */
export function ProgressBar({ label, fraction, detail, onCancel }: ProgressBarProps) {
  const { colors, radius, spacing } = useTheme();
  const percent = Math.round(Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0)) * 100);

  return (
    <View style={{ gap: spacing.xs }}>
      <View style={styles.row}>
        <AppText variant="label" weight="semibold">
          {label}
        </AppText>
        <AppText variant="label" weight="bold" color="primary">{`${percent}%`}</AppText>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        style={[styles.track, { backgroundColor: colors.surfaceRaised, borderRadius: radius.pill }]}
      >
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors.primary, borderRadius: radius.pill }]} />
      </View>
      {detail || onCancel ? (
        <View style={styles.row}>
          <AppText variant="caption" color="textMuted">
            {detail ?? ''}
          </AppText>
          {onCancel ? <Button label="إلغاء" onPress={onCancel} variant="ghost" size="sm" /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  track: { height: 8, overflow: 'hidden' },
  fill: { height: '100%' },
});
