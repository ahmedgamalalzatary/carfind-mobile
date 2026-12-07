// The subscription notice under the header (contract 2): red when expired (the user keeps working),
// amber at 4 days or less (can be hidden until the app restarts). Unlimited shows a green badge on
// the profile instead of a banner.
import { useEffect, useState } from 'react';
import { create } from 'zustand';

import { AppText, Banner } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { useSession } from '@/stores/session';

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
    return <Banner flush tone="danger" message="اشتراكك منتهي. تواصل مع الأدمن للتجديد." />;
  }
  if (status.kind === 'endingSoon' && dismissed !== status.expiresAt) {
    return (
      <Banner
        flush
        tone="warning"
        message={`اشتراكك ينتهي خلال ${status.remaining}، في ${formatDateTime(status.expiresAt)}. تواصل مع الأدمن للتجديد.`}
        onDismiss={() => dismiss(status.expiresAt)}
      />
    );
  }
  return null;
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
