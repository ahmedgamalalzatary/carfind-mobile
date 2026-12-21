// The subscription notice under the header (contract 2): red when expired (the user keeps working),
// amber at 4 days or less (can be hidden until the app restarts). Unlimited shows a green badge on
// the profile instead of a banner.
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { create } from 'zustand';

import { AppText, Icon, type IconName } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { subscriptionStatus, type SubscriptionStatus } from './subscription';

/** Hidden for this app run only: not saved. */
const useDismissed = create<{ expiresAt: string | null; dismiss: (expiresAt: string) => void }>()((set) => ({
  expiresAt: null,
  dismiss: (expiresAt) => set({ expiresAt }),
}));

/** The status, re-read every minute so the remaining time stays true. */
export function useSubscription(): SubscriptionStatus {
  const expiresAt = useSession((s) => s.session?.user.subscriptionExpiresAt ?? null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return subscriptionStatus(expiresAt, now);
}

export function SubscriptionBanner() {
  const status = useSubscription();
  const dismissed = useDismissed((s) => s.expiresAt);
  const dismiss = useDismissed((s) => s.dismiss);

  if (status.kind === 'expired') {
    return (
      <Notice
        tone="danger"
        icon="alert"
        title="اشتراكك منتهي. تواصل مع الأدمن للتجديد."
        about={`تاريخ الانتهاء: ${formatDateTime(status.expiresAt)}`}
      />
    );
  }
  if (status.kind === 'endingSoon' && dismissed !== status.expiresAt) {
    return (
      <Notice
        tone="warning"
        icon="timer-sand"
        title={`اشتراكك ينتهي خلال ${status.remaining}`}
        about={`ينتهي في: ${formatDateTime(status.expiresAt)} • يرجى التجديد لضمان استمرار الخدمة`}
        onDismiss={() => dismiss(status.expiresAt)}
      />
    );
  }
  return null;
}

/** The first app's notice card: a round icon, what is happening in bold, the date under it. */
function Notice({ tone, icon, title, about, onDismiss }: { tone: 'danger' | 'warning'; icon: IconName; title: string; about: string; onDismiss?: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const strong = colors[tone];
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        marginHorizontal: spacing.md,
        marginVertical: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm + 2,
        borderRadius: radius.md,
        borderWidth: 1.2,
        borderColor: `${strong}B3`,
        backgroundColor: tone === 'danger' ? colors.dangerSoft : colors.warningSoft,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: `${strong}66`,
          backgroundColor: `${strong}26`,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={20} color={tone} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="label" weight="bold">
          {title}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {about}
        </AppText>
      </View>
      {onDismiss ? (
        <Pressable accessibilityRole="button" accessibilityLabel="إخفاء التنبيه" onPress={onDismiss} hitSlop={14}>
          <Icon name="close" size={18} color="textMuted" />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A one-line summary for the profile and settings. */
export function SubscriptionSummary() {
  const status = useSubscription();
  if (status.kind === 'unlimited') return <AppText color="success" weight="bold">غير محدود (دائم)</AppText>;
  if (status.kind === 'expired') return <AppText color="danger" weight="bold">{`منتهي منذ ${formatDateTime(status.expiresAt)}`}</AppText>;
  if (status.kind === 'endingSoon') {
    return <AppText color="warning" weight="bold">{`ينتهي خلال ${status.remaining} (${formatDateTime(status.expiresAt)})`}</AppText>;
  }
  return <AppText>{`ساري حتى ${formatDateTime(status.expiresAt)} • متبقٍ ${status.remaining}`}</AppText>;
}
