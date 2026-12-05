import type { ReactNode } from 'react';

import { EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { useMyPermissions } from '@/features/auth/queries';
import { useSession } from '@/stores/session';

import { PERMISSION_INFO, type PermissionKey } from './permissions';

/** Shows the children only with the permission on; otherwise explains who can turn it on (contract 2). */
export function PermissionGate({ needs, children }: { needs: PermissionKey; children: ReactNode }) {
  const role = useSession((s) => s.session?.user.role);
  const permissions = useMyPermissions();

  if (role === 'SuperAdmin' && (needs === 'canRecord' || needs === 'canCheck')) return <>{children}</>;
  if (permissions.isPending) return <LoadingState />;
  if (permissions.isError) {
    return <ErrorState message={permissions.error.message} onRetry={() => void permissions.refetch()} />;
  }
  if (!permissions.data[needs]) {
    return <EmptyState title={`${PERMISSION_INFO[needs].label} غير متاح`} hint={PERMISSION_INFO[needs].denied} />;
  }
  return <>{children}</>;
}
