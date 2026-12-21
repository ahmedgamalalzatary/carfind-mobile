import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText, Icon } from '@/components/ui';
import { tick } from '@/lib/haptics';
import { useTheme } from '@/theme';

import type { SavedAccount } from './savedAccounts';

type Props = {
  accounts: SavedAccount[];
  /** The email now in the field: its account is marked. */
  current: string;
  disabled?: boolean;
  onPick: (account: SavedAccount) => void;
  onForget: (account: SavedAccount) => void;
};

/** "الحسابات المحفوظة": one tap fills the email. The ✕ takes the account off this phone's list. */
export function SavedAccountsRow({ accounts, current, disabled = false, onPick, onForget }: Props) {
  const { colors, radius, spacing, touchTarget } = useTheme();
  if (!accounts.length) return null;
  const typed = current.trim().toLowerCase();

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon name="account-cog" size={18} color="primary" />
        <AppText variant="label" weight="bold" color="textMuted">
          الحسابات المحفوظة:
        </AppText>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.sm }}>
        {accounts.map((account) => {
          const name = account.name || account.email;
          const on = account.email.toLowerCase() === typed;
          return (
            <View
              key={account.email}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: touchTarget - 4,
                borderRadius: radius.pill,
                borderWidth: 1,
                borderColor: on ? colors.primary : colors.border,
                backgroundColor: on ? colors.primarySoft : colors.surface,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={name}
                accessibilityHint={account.email}
                accessibilityState={{ selected: on, disabled }}
                disabled={disabled}
                onPress={() => {
                  tick.selection();
                  onPick(account);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch', paddingStart: spacing.sm + 2 }}
              >
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: on ? colors.primary : colors.surfaceRaised,
                  }}
                >
                  <AppText variant="caption" weight="bold" color={on ? 'textOnPrimary' : 'text'}>
                    {name.charAt(0).toUpperCase()}
                  </AppText>
                </View>
                <AppText variant="label" weight={on ? 'bold' : 'semibold'} numberOfLines={1} style={{ maxWidth: 180 }}>
                  {name}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`إزالة ${name} من الحسابات المحفوظة`}
                disabled={disabled}
                onPress={() => {
                  tick.selection();
                  onForget(account);
                }}
                style={{ alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: spacing.md }}
              >
                <MaterialCommunityIcons name="close" size={16} color={colors.textSubtle} />
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
