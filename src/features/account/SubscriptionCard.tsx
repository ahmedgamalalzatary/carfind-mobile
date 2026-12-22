// The subscription in the first app's look (contract 2, 12): a card on the profile, a line in the settings.
import { AppText, Badge, Card, Field, IconTile, type IconName } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { useTheme } from '@/theme';

import { CardHead } from './CardHead';
import type { SubscriptionStatus } from './subscription';
import { useSubscription } from './SubscriptionBanner';

type Look = { tone: 'success' | 'warning' | 'danger'; icon: IconName; state: string };

const LOOKS: Record<SubscriptionStatus['kind'], Look> = {
  unlimited: { tone: 'success', icon: 'infinity', state: 'غير محدود (دائم)' },
  active: { tone: 'success', icon: 'check-circle-outline', state: 'نشط وسارٍ' },
  endingSoon: { tone: 'warning', icon: 'timer-sand', state: 'ينتهي قريباً' },
  expired: { tone: 'danger', icon: 'alert-circle-outline', state: 'منتهي الصلاحية' },
};

export function SubscriptionCard() {
  const { colors } = useTheme();
  const status = useSubscription();
  const { tone, icon, state } = LOOKS[status.kind];
  return (
    <Card style={status.kind === 'expired' ? { borderColor: `${colors.danger}66` } : undefined}>
      <CardHead
        mark={<IconTile name="card-account-details-outline" tone={tone} size={32} round />}
        title="حالة وصلاحية الاشتراك"
        trailing={<Badge text={state} tone={tone} icon={icon} />}
      />
      {status.kind === 'unlimited' ? (
        <AppText variant="label" color="textMuted">
          اشتراكك دائم ولا يرتبط بتاريخ انتهاء.
        </AppText>
      ) : status.kind === 'expired' ? (
        <>
          <AppText variant="label" weight="bold" color="danger">
            {`انتهت فترة اشتراكك في: ${formatDateTime(status.expiresAt)}`}
          </AppText>
          <AppText variant="caption" color="textMuted">
            تواصل مع مشرف مجموعتك أو مع إدارة النظام لتجديد الاشتراك.
          </AppText>
        </>
      ) : (
        <>
          <Field label="تاريخ الانتهاء:" value={formatDateTime(status.expiresAt)} />
          <Field label="المدة المتبقية:" value={`متبقٍ ${status.remaining}`} color={tone} />
        </>
      )}
    </Card>
  );
}

export function SubscriptionField() {
  const status = useSubscription();
  const { tone, state } = LOOKS[status.kind];
  const value =
    status.kind === 'unlimited'
      ? state
      : status.kind === 'active'
        ? formatDateTime(status.expiresAt)
        : `${formatDateTime(status.expiresAt)} (${state})`;
  return <Field label="فترة صلاحية الاشتراك" value={value} color={tone} />;
}
