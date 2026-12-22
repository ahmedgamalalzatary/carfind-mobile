import { useEffect } from 'react';

import { ChangePasswordPopup } from '@/features/auth/ChangePasswordPopup';
import { SettingsSheet } from '@/features/settings/SettingsSheet';
import { BroadcastSheet } from '@/features/superadmin/BroadcastSheet';

import { useAccountPopup } from './popups';

/** Shows the one that was asked for, over any signed-in page. */
export function AccountPopups() {
  const open = useAccountPopup((s) => s.open);
  const close = useAccountPopup((s) => s.close);
  // Signing out takes this away; the next user must not find a popup open.
  useEffect(() => close, [close]);

  if (open === 'settings') return <SettingsSheet onClose={close} />;
  if (open === 'password') return <ChangePasswordPopup onClose={close} />;
  if (open === 'broadcast') return <BroadcastSheet onClose={close} />;
  return null;
}
