// Who is signed in, as the app keeps it (contract 2, 3).

export const ROLES = ['SuperAdmin', 'Admin', 'User'] as const;
export type Role = (typeof ROLES)[number];

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

export type SessionUser = {
  id: string;
  fullName: string;
  role: Role;
  /** ISO date, or null for an unlimited subscription. */
  subscriptionExpiresAt: string | null;
  /** The email typed at login (the server's reply has none); kept across refreshes. */
  email?: string | null;
};

export type Session = {
  accessToken: string;
  accessExpiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
  user: SessionUser;
};

export type Permissions = {
  role: Role;
  canManageCheckFiles: boolean;
  canUploadDataFiles: boolean;
  canSort: boolean;
  canRecord: boolean;
  canCheck: boolean;
  /** Data files the user may sort against; empty = all of the group's files. */
  sortableDataFileIds: string[];
};

export type MyGroup = { groupId: string; groupName: string };

/** The name each role goes by in the app (contract 1). */
export const ROLE_LABELS: Record<Role, string> = {
  SuperAdmin: 'المشرف العام',
  Admin: 'مشرف',
  User: 'باحث ميداني',
};

/** Where each role lands after login (contract 3). */
export const HOME_BY_ROLE = {
  SuperAdmin: '/super-admin/groups',
  Admin: '/admin/sorting',
  User: '/user/sorting',
} as const satisfies Record<Role, string>;
