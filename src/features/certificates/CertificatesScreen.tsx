// Lease certificates (contract 10): Certificates and Batches for everyone; the super admin also has
// Drive sync. An admin sees exactly what a user sees (the owner's decision).
import { useState } from 'react';
import { View } from 'react-native';

import type { IconName } from '@/components/ui';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme';

import { BatchesTab } from './BatchesTab';
import { CertificatesTab } from './CertificatesTab';
import { DriveTab } from './DriveTab';
import { Choices } from '@/components/ui/Choices';
import { canManageDrive } from './rules';

type Tab = 'certificates' | 'batches' | 'drive';

export function CertificatesScreen() {
  const { spacing } = useTheme();
  const drive = canManageDrive(useSession((s) => s.session?.user.role));
  const [tab, setTab] = useState<Tab>('certificates');
  const tabs: (readonly [Tab, string, IconName])[] = [
    ['certificates', 'الشهادات', 'certificate-outline'],
    ['batches', 'الدفعات', 'layers'],
    ...(drive ? [['drive', 'مزامنة Drive', 'google-drive'] as const] : []),
  ];
  const shown = tab === 'drive' && !drive ? 'certificates' : tab;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: spacing.lg, paddingBottom: 0 }}>
        <Choices role="tab" options={tabs} value={shown} onChange={setTab} />
      </View>
      {shown === 'certificates' ? <CertificatesTab /> : shown === 'batches' ? <BatchesTab /> : <DriveTab />}
    </View>
  );
}
