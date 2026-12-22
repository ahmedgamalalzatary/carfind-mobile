// The profile (contract 12), in the first app's look: who is signed in (name, email, role, group), the
// subscription and time left, the five permissions with what each allows, the wanted plates of the
// current live session, change password and logout.
import { View } from 'react-native';

import { AppText, Badge, Button, Card, ErrorState, Icon, IconTile, LoadingState, PersonHero, PlateTag, Screen } from '@/components/ui';
import { useMyGroup, useMyPermissions } from '@/features/auth/queries';
import { ROLE_LABELS } from '@/features/auth/types';
import { useAskLogout } from '@/features/auth/useAskLogout';
import type { LivePlate } from '@/features/live/rules';
import { useLiveStore } from '@/features/live/store';
import { formatDateTime, formatNumber } from '@/lib/format';
import { formatPlate } from '@/lib/plate';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { CardHead } from './CardHead';
import { PermissionTile } from './PermissionCard';
import { PERMISSION_ORDER } from './permissions';
import { useAccountPopup } from './popups';
import { SubscriptionCard } from './SubscriptionCard';

export const SHELL_EDGES = ['bottom', 'left', 'right'] as const;

/** The rest is on the live check page. */
const PLATES_SHOWN = 5;

export function ProfilePreview({ onChangePassword = () => useAccountPopup.getState().show('password') }: { onChangePassword?: () => void }) {
  const { colors, spacing } = useTheme();
  const askLogout = useAskLogout();
  const user = useSession((s) => s.session?.user);
  const permissions = useMyPermissions();
  const group = useMyGroup();
  // The phone keeps the last session's plates; they may be of whoever signed in here before.
  const mine = useLiveStore((s) => s.ownerId !== null && s.ownerId === user?.id);
  const plates = useLiveStore((s) => s.plates);
  const wanted = mine ? plates.filter((p) => p.isMatched) : [];
  const allowed = permissions.data ? PERMISSION_ORDER.filter((k) => permissions.data[k]).length : 0;

  return (
    <Screen edges={[...SHELL_EDGES]}>
      <PersonHero name={user?.fullName ?? ''} email={user?.email} active>
        {user ? <Badge text={ROLE_LABELS[user.role]} tone="primary" /> : null}
        {group.isPending ? null : group.isError ? (
          <AppText variant="caption" color="danger">
            {group.error.message}
          </AppText>
        ) : (
          <Badge text={group.data?.groupName ?? 'لست في مجموعة بعد'} tone={group.data ? 'info' : 'warning'} />
        )}
      </PersonHero>

      <SubscriptionCard />

      <Card>
        <View style={{ gap: spacing.xs }}>
          <CardHead
            mark={<IconTile name="shield-check" size={32} round />}
            title="صلاحيات الحساب والنطاق الميداني"
            trailing={
              permissions.data ? (
                <Badge text={`${allowed} من ${PERMISSION_ORDER.length} مفعّلة`} tone={allowed === PERMISSION_ORDER.length ? 'primary' : 'teal'} />
              ) : null
            }
          />
          <AppText variant="caption" color="textMuted">
            ما يسمح به حسابك في العمل الميداني والفرز:
          </AppText>
        </View>
        {permissions.isPending ? (
          <LoadingState />
        ) : permissions.isError ? (
          <ErrorState message={permissions.error.message} onRetry={() => void permissions.refetch()} />
        ) : (
          <View style={{ gap: spacing.sm + 2 }}>
            {PERMISSION_ORDER.map((key) => (
              <PermissionTile key={key} permission={key} on={permissions.data[key]} />
            ))}
          </View>
        )}
      </Card>

      <Card style={wanted.length ? { borderColor: `${colors.success}80` } : undefined}>
        <CardHead
          mark={<Icon name={wanted.length ? 'bell-ring' : 'check-decagram-outline'} size={22} color="primary" />}
          title={`سجل الرصد والمطابقات (${formatNumber(wanted.length)})`}
        />
        {wanted.length ? (
          <>
            {wanted.slice(0, PLATES_SHOWN).map((p) => (
              <WantedRow key={p.id} plate={p} />
            ))}
            {wanted.length > PLATES_SHOWN ? (
              <AppText variant="caption" color="textMuted">
                {`آخر ${PLATES_SHOWN} لوحات من ${formatNumber(wanted.length)}؛ البقية في صفحة التشييك.`}
              </AppText>
            ) : null}
          </>
        ) : (
          <AppText variant="label" color="textMuted">
            لا توجد مركبات مطلوبة مرصودة في هذه الجلسة حتى الآن.
          </AppText>
        )}
      </Card>

      <Button label="تغيير كلمة المرور" icon="lock-reset" variant="secondary" onPress={onChangePassword} fullWidth />
      <Button label="تسجيل الخروج من الحساب" icon="logout" variant="dangerOutline" onPress={askLogout} fullWidth style={{ backgroundColor: colors.dangerSoft }} />
    </Screen>
  );
}

function WantedRow({ plate: p }: { plate: LivePlate }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      style={{
        gap: spacing.xs,
        padding: spacing.sm + 2,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: `${colors.success}4D`,
        backgroundColor: colors.successSoft,
      }}
    >
      <PlateTag plate={formatPlate(p.normalizedPlate)} tone="success" />
      <AppText variant="caption" color="textMuted">
        {[p.vehicleType, p.bankName, formatDateTime(p.checkedAt)].filter(Boolean).join(' • ')}
      </AppText>
    </View>
  );
}
