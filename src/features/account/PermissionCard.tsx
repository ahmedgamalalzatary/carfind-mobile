// One permission as the first app drew it: an icon tile, its name and what it allows, and whether it is
// on. With onChange it is a switch; without, it only tells.
import { Switch, View } from 'react-native';

import { AppText, Badge, SectionHeader, type IconName } from '@/components/ui';
import { useTheme } from '@/theme';

import { PERMISSION_INFO, type PermissionKey } from './permissions';

const ICONS: Record<PermissionKey, IconName> = {
  canSort: 'filter-variant',
  canRecord: 'microphone-outline',
  canCheck: 'shield-search',
  canManageCheckFiles: 'file-check-outline',
  canUploadDataFiles: 'database-arrow-up-outline',
};

export function PermissionCard({ permission, on, onChange }: { permission: PermissionKey; on: boolean; onChange?: (value: boolean) => void }) {
  const { colors, radius, spacing } = useTheme();
  const { label, explains } = PERMISSION_INFO[permission];
  return (
    <View
      accessible={!onChange}
      accessibilityLabel={onChange ? undefined : `${label}: ${on ? 'مفعّلة' : 'غير مفعّلة'}. ${explains}`}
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
        icon={ICONS[permission]}
        tone={on ? 'primary' : 'neutral'}
        trailing={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Badge text={on ? 'مفعّلة' : 'غير مفعّلة'} tone={on ? 'success' : 'default'} icon={on ? 'check-circle' : 'minus-circle-outline'} />
            {onChange ? (
              <Switch
                accessibilityLabel={label}
                value={on}
                onValueChange={onChange}
                trackColor={{ true: `${colors.primary}66`, false: colors.border }}
                thumbColor={on ? colors.primary : colors.textSubtle}
                ios_backgroundColor={colors.border}
              />
            ) : null}
          </View>
        }
      />
      <AppText variant="caption" color="textMuted">
        {explains}
      </AppText>
    </View>
  );
}
