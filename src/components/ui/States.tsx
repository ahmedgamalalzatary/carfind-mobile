import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { toneColors, useTheme, type Tone } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';
import type { IconName } from './Icon';

/** The large icon on a soft circle that heads an empty or failed state. */
function StateMark({ icon, tone }: { icon: IconName; tone: Tone }) {
  const { colors } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  return (
    <View style={[styles.mark, { backgroundColor: soft }]}>
      <MaterialCommunityIcons name={icon} size={34} color={strong} />
    </View>
  );
}

/** Nothing to show yet, with a hint on what to do next. */
export function EmptyState({
  title,
  hint,
  action,
  icon = 'tray-remove',
}: {
  title: string;
  hint?: string;
  action?: { label: string; onPress: () => void };
  icon?: IconName;
}) {
  const { spacing } = useTheme();
  return (
    <View style={[styles.center, { gap: spacing.sm, padding: spacing.xl }]}>
      <StateMark icon={icon} tone="neutral" />
      <AppText variant="title" weight="bold" align="center">
        {title}
      </AppText>
      {hint ? (
        <AppText color="textMuted" align="center">
          {hint}
        </AppText>
      ) : null}
      {action ? <Button label={action.label} onPress={action.onPress} variant="secondary" style={{ marginTop: spacing.sm }} /> : null}
    </View>
  );
}

export function LoadingState({ label = 'جارٍ التحميل' }: { label?: string }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={[styles.center, { gap: spacing.md, padding: spacing.xl }]} accessibilityLiveRegion="polite">
      <ActivityIndicator size="large" color={colors.primary} />
      <AppText color="textMuted" align="center">
        {label}
      </AppText>
    </View>
  );
}

/** A failed load: the Arabic message from ApiError, and a retry when it may help. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { spacing } = useTheme();
  return (
    <View style={[styles.center, { gap: spacing.sm, padding: spacing.xl }]} accessibilityLiveRegion="polite">
      <StateMark icon="cloud-alert-outline" tone="danger" />
      <AppText variant="title" weight="bold" color="danger" align="center">
        تعذّر التحميل
      </AppText>
      <AppText color="textMuted" align="center">
        {message}
      </AppText>
      {onRetry ? (
        <Button label="إعادة المحاولة" onPress={onRetry} variant="secondary" icon="refresh" style={{ marginTop: spacing.sm }} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
});
