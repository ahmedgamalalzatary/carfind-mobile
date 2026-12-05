import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { AppText } from './AppText';
import { Button } from './Button';

/** Nothing to show yet, with a hint on what to do next. */
export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: { label: string; onPress: () => void } }) {
  const { spacing } = useTheme();
  return (
    <View style={[styles.center, { gap: spacing.sm, padding: spacing.xl }]}>
      <AppText variant="title" weight="bold" align="center">
        {title}
      </AppText>
      {hint ? (
        <AppText color="textMuted" align="center">
          {hint}
        </AppText>
      ) : null}
      {action ? <Button label={action.label} onPress={action.onPress} variant="secondary" /> : null}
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
    <View style={[styles.center, { gap: spacing.md, padding: spacing.xl }]} accessibilityLiveRegion="polite">
      <AppText variant="title" weight="bold" color="danger" align="center">
        تعذّر التحميل
      </AppText>
      <AppText color="textMuted" align="center">
        {message}
      </AppText>
      {onRetry ? <Button label="إعادة المحاولة" onPress={onRetry} variant="secondary" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
