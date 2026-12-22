// One permission as the first app drew it: PermissionTile tells the user on the profile whether they have
// it and what that means; PermissionCard is a switch for whoever manages the account.
import { Switch, View } from 'react-native';

import { AppText, Badge, SectionHeader, type IconName } from '@/components/ui';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import { PERMISSION_INFO, type PermissionKey } from './permissions';

const ICONS: Record<PermissionKey, { on: IconName; off: IconName }> = {
  canSort: { on: 'filter', off: 'filter-off' },
  canManageCheckFiles: { on: 'text-box-check', off: 'text-box-check' },
  canUploadDataFiles: { on: 'file-upload', off: 'file-upload-outline' },
  canRecord: { on: 'microphone', off: 'microphone-off' },
  canCheck: { on: 'magnify', off: 'magnify-close' },
};

/** Green with a tick, or red with a lock. */
export function PermissionTile({ permission, on }: { permission: PermissionKey; on: boolean }) {
  const { colors, radius, spacing } = useTheme();
  const info = PERMISSION_INFO[permission];
  const state = on ? 'مفعّلة' : (info.offState ?? 'غير مفعّلة');
  const about = on ? info.on : info.off;
  const strong = on ? colors.primary : colors.danger;
  return (
    <View
      accessible
      accessibilityLabel={`${info.name}: ${state}. ${about}`}
      style={{
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: `${strong}40`,
        backgroundColor: on ? `${strong}0D` : colors.dangerSoft,
      }}
    >
      <SectionHeader
        plain
        title={info.name}
        icon={on ? ICONS[permission].on : ICONS[permission].off}
        tone={on ? 'primary' : 'danger'}
        trailing={<Badge text={state} tone={on ? 'primary' : 'danger'} icon={on ? 'check-circle' : 'lock-outline'} />}
      />
      <AppText variant="caption" color="textMuted">
        {about}
      </AppText>
    </View>
  );
}

export function PermissionCard({ permission, on, onChange }: { permission: PermissionKey; on: boolean; onChange: (value: boolean) => void }) {
  const { colors, radius, spacing } = useTheme();
  const { label, explains } = PERMISSION_INFO[permission];
  return (
    <View
      style={{
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: on ? `${colors.primary}70` : colors.border,
        backgroundColor: on ? colors.primarySoft : colors.surface,
      }}
    >
      <SectionHeader
        plain
        title={label}
        icon={ICONS[permission].on}
        tone={on ? 'primary' : 'neutral'}
        trailing={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Badge text={on ? 'مفعّلة' : 'غير مفعّلة'} tone={on ? 'success' : 'default'} icon={on ? 'check-circle' : 'minus-circle-outline'} />
            <Switch
              accessibilityLabel={label}
              value={on}
              onValueChange={(value) => {
                tick.selection();
                onChange(value);
              }}
              trackColor={{ true: `${colors.primary}66`, false: colors.border }}
              thumbColor={on ? colors.primary : colors.textSubtle}
              ios_backgroundColor={colors.border}
            />
          </View>
        }
      />
      <AppText variant="caption" color="textMuted">
        {explains}
      </AppText>
    </View>
  );
}
