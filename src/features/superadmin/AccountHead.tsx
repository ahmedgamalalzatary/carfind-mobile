// What an admin's card and a user's card share.
import { View } from 'react-native';

import { AppText, Avatar, Badge, type IconName } from '@/components/ui';
import { useTheme } from '@/theme';

import { subscriptionState, type AdminRow, type UserRow } from './rules';

const SUBSCRIPTION_TONES = { unlimited: 'success', active: 'default', endingSoon: 'warning', expired: 'danger' } as const;

/** Who it is, whether the account works, and until when. */
export function AccountHead({ account: a, icon }: { account: AdminRow | UserRow; icon: IconName }) {
  const { spacing } = useTheme();
  const subscription = subscriptionState(a.subscriptionExpiresAt, new Date());
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <Avatar active={a.isActive} size={46} icon={icon} />
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <AppText weight="bold" numberOfLines={1} style={{ textDecorationLine: a.isActive ? 'none' : 'line-through' }}>
          {a.fullName}
        </AppText>
        <AppText variant="caption" color="textMuted" numberOfLines={1} style={{ writingDirection: 'ltr', textAlign: 'right' }}>
          {a.email}
        </AppText>
      </View>
      <View style={{ alignItems: 'flex-end', gap: spacing.xs }}>
        <Badge text={a.isActive ? 'نشط' : 'معطل'} tone={a.isActive ? 'primary' : 'danger'} />
        <Badge text={subscription.text} tone={SUBSCRIPTION_TONES[subscription.kind]} icon="timer-sand" />
      </View>
    </View>
  );
}

/** Something the account may do, or may not. */
export function AllowedBadge({ label, on }: { label: string; on: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${on ? 'مفعّل' : 'غير مفعّل'}`}>
      <Badge text={label} tone={on ? 'primary' : 'default'} icon={on ? 'check-circle' : 'close-circle-outline'} />
    </View>
  );
}
