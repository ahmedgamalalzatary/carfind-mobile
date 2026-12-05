// Sample sessions and server replies for the login and session tests.
import type { Role, Session } from '@/features/auth/types';
import { useSession } from '@/stores/session';

/** The backend's login / refresh `data`. */
export const loginReply = (role: string = 'User', fullName = 'أحمد علي') => ({
  accessToken: 'access-1',
  expireAt: '2026-12-05T12:00:00Z',
  refreshToken: 'refresh-1',
  refreshTokenExpireAt: '2027-01-04T12:00:00Z',
  userLogin: { id: 'u1', fullName, role, subscriptionExpiresAt: null },
});

export const makeSession = (overrides: Partial<Session> = {}, role: Role = 'User'): Session => ({
  accessToken: 'access-0',
  accessExpiresAt: '2026-12-05T12:00:00Z',
  refreshToken: 'refresh-0',
  refreshExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  user: { id: 'u1', fullName: 'أحمد علي', role, subscriptionExpiresAt: null },
  ...overrides,
});

export const permissionsReply = (overrides: Record<string, unknown> = {}) => ({
  role: 'User',
  canManageCheckFiles: false,
  canUploadDataFiles: false,
  canSort: true,
  canRecord: true,
  canCheck: false,
  sortableDataFileIds: [],
  ...overrides,
});

export function resetSession() {
  useSession.setState({ status: 'restoring', session: null, notice: null });
}

export async function signedInAs(role: Role = 'User') {
  resetSession();
  await useSession.getState().signIn(makeSession({}, role));
}

export const dataFile = (overrides: Record<string, unknown> = {}) => ({
  id: 'f1',
  fileName: 'حي الملز.xlsx',
  rowCount: 1200,
  isActiveForFiltering: true,
  sortOrder: 1,
  requiresPassword: false,
  ownerName: 'أحمد علي',
  importStatus: 'Completed',
  createdAt: '2026-12-01T10:00:00',
  ...overrides,
});

export const dataFilesReply = (items: unknown[], header: Record<string, unknown> = {}) => ({
  header: {
    totalFilesCount: items.length,
    groupTotalRows: 2500,
    currentUserRows: 1200,
    groupName: 'فريق الشمال',
    maxRows: 10000,
    remainingRows: 7500,
    ...header,
  },
  items,
});

export const checkFile = (overrides: Record<string, unknown> = {}) => ({
  id: 'c1',
  fileName: 'المجمع ديسمبر.xlsx',
  totalPlates: 5000,
  isActive: true,
  uploaderName: 'سارة',
  createdAt: '2026-12-03T10:00:00',
  ...overrides,
});
