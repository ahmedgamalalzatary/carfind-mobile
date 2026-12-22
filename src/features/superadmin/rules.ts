// The super admin's control panel (contract 13): the shapes SuperAdmin{Admins,Users,Groups}
// Controller send, the form checks (the same limits as the DTOs), the
// subscription preview, and the list filters and counts.
import { WARN_BEFORE_MS } from '@/features/account/subscription';
import type { CheckFile, DataFile, DataFilesHeader } from '@/features/files/rules';
import { formatDateTime } from '@/lib/format';

/** AdminResponseDto */
export type AdminRow = {
  id: string;
  fullName: string;
  email: string;
  isActive: boolean;
  canRecord: boolean;
  canCheck: boolean;
  createdAt: string;
  administeredGroupId: string | null;
  administeredGroupName: string | null;
  subscriptionExpiresAt: string | null;
};

export type UserPermissions = { canManageCheckFiles: boolean; canUploadDataFiles: boolean; canSort: boolean };

/** UserResponseDto */
export type UserRow = {
  id: string;
  fullName: string;
  email: string;
  isActive: boolean;
  canRecord: boolean;
  canCheck: boolean;
  createdAt: string;
  groupId: string | null;
  groupName: string | null;
  subscriptionExpiresAt: string | null;
  maxDataFileRows: number | null;
  permissions: UserPermissions;
};

/** GroupResponseDto */
export type GroupRow = {
  id: string;
  name: string;
  isActive: boolean;
  adminId: string | null;
  adminName: string | null;
  membersCount: number;
  createdAt: string;
  maxDataFileRows: number | null;
};

/** A group picked for someone. */
export type GroupPick = { id: string; name: string };

/** DeleteUserResultDto */
export type DeleteResult = { transferredDataFiles: number; transferredCheckFiles: number; transferredToAdminName: string | null };

/** ChangeGroupAdminResultDto */
export type TransferResult = { newAdminName: string; oldAdminName: string | null; transferredDataFilesCount: number; transferredCheckFilesCount: number };

/** SuperAdminScopeFilesDto: every file of a group, or of someone outside any group. */
export type ScopeFiles = { dataFiles: { header: DataFilesHeader; items: DataFile[] }; checkFiles: CheckFile[] };

export type AccountForm = { fullName: string; email: string; password: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 8;

/** Create (password required) or edit (new password optional): name up to 150, valid email, password 8 to 128. */
export function accountProblem(form: AccountForm, passwordRequired: boolean): string | null {
  const name = form.fullName.trim();
  if (!name) return 'الاسم مطلوب.';
  if (name.length > 150) return 'الاسم لا يزيد عن 150 حرفاً.';
  if (!EMAIL.test(form.email.trim())) return 'البريد الإلكتروني غير صالح.';
  if ((passwordRequired || form.password) && form.password.length < MIN_PASSWORD) return `كلمة المرور ${MIN_PASSWORD} أحرف على الأقل.`;
  if (form.password.length > 128) return 'كلمة المرور لا تزيد عن 128 حرفاً.';
  return null;
}

export function groupNameProblem(name: string): string | null {
  if (!name.trim()) return 'اسم المجموعة مطلوب.';
  if (name.trim().length > 150) return 'اسم المجموعة لا يزيد عن 150 حرفاً.';
  return null;
}

export const QUICK_MONTHS = [1, 2, 3, 6, 12];

const isFuture = (iso: string | null, now: Date) => iso !== null && new Date(iso).getTime() > now.getTime();
export const isExpired = (iso: string | null, now: Date) => iso !== null && !isFuture(iso, now);

/** SetUserSubscriptionAsync: months extend the current expiry while it is still valid, else from now. */
export function subscriptionPreview(current: string | null, months: number, now: Date): Date {
  const from = isFuture(current, now) ? new Date(current!) : new Date(now);
  // Like .NET's AddMonths: the 31st plus a month is the month's last day, never the next month.
  const result = new Date(from);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const last = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, last));
  return result;
}

export function subscriptionText(expiresAt: string | null, now: Date): string {
  if (!expiresAt) return 'غير محدود';
  return isFuture(expiresAt, now) ? `حتى ${formatDateTime(expiresAt)}` : `منتهي منذ ${formatDateTime(expiresAt)}`;
}

const two = (n: number) => String(n).padStart(2, '0');

/** A subscription in a word or two, for a card. */
export function subscriptionState(expiresAt: string | null, now: Date): { kind: 'unlimited' | 'expired' | 'endingSoon' | 'active'; text: string } {
  if (!expiresAt) return { kind: 'unlimited', text: 'غير محدود' };
  if (!isFuture(expiresAt, now)) return { kind: 'expired', text: 'منتهٍ' };
  const end = new Date(expiresAt);
  const text = `حتى ${end.getFullYear()}/${two(end.getMonth() + 1)}/${two(end.getDate())}`;
  return { kind: end.getTime() - now.getTime() <= WARN_BEFORE_MS ? 'endingSoon' : 'active', text };
}

export const monthsLabel = (n: number) => (n === 1 ? '+ شهر واحد' : n === 2 ? '+ شهرين' : n === 12 ? '+ سنة كاملة' : `+ ${n} أشهر`);

/** The days of a month (0 = January) for a calendar whose weeks start on Saturday; null before the first. */
export function monthDays(year: number, month: number): (number | null)[] {
  const before = (new Date(year, month, 1).getDay() + 1) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  return [...Array<null>(before).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
}

export type ClockTime = { hour: number; minute: number; pm: boolean };

/** That day at a time read off a 12-hour clock. */
export const atTime = (day: Date, { hour, minute, pm }: ClockTime) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), (hour % 12) + (pm ? 12 : 0), minute);

export const exactDateProblem = (date: Date, now: Date) => (date.getTime() <= now.getTime() ? 'تاريخ الانتهاء لازم يكون في المستقبل.' : null);

export type UserFilter = 'all' | 'active' | 'disabled' | 'noGroup' | 'expired';

const has = (value: string | null | undefined, term: string) => (value ?? '').toLowerCase().includes(term);

export function filterUsers(users: UserRow[], q: { filter: UserFilter; groupId: string | null; search: string }, now: Date): UserRow[] {
  const term = q.search.trim().toLowerCase();
  return users.filter((u) => {
    if (q.filter === 'active' && !u.isActive) return false;
    if (q.filter === 'disabled' && u.isActive) return false;
    if (q.filter === 'noGroup' && u.groupId) return false;
    if (q.filter === 'expired' && !isExpired(u.subscriptionExpiresAt, now)) return false;
    if (q.groupId && u.groupId !== q.groupId) return false;
    return !term || has(u.fullName, term) || has(u.email, term) || has(u.groupName, term);
  });
}

export const userKpis = (users: UserRow[], now: Date) => ({
  total: users.length,
  active: users.filter((u) => u.isActive).length,
  disabled: users.filter((u) => !u.isActive).length,
  noGroup: users.filter((u) => !u.groupId).length,
  expired: users.filter((u) => isExpired(u.subscriptionExpiresAt, now)).length,
});

/** The groups the users are in, the largest first, to filter by. */
export function userGroups(users: UserRow[]): (GroupPick & { count: number })[] {
  const groups = new Map<string, GroupPick & { count: number }>();
  for (const u of users) {
    if (!u.groupId) continue;
    const seen = groups.get(u.groupId);
    if (seen) seen.count++;
    else groups.set(u.groupId, { id: u.groupId, name: u.groupName ?? 'مجموعة', count: 1 });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

export type GroupFilter = 'all' | 'active' | 'disabled' | 'noAdmin';
export function filterGroups(groups: GroupRow[], filter: GroupFilter, search: string): GroupRow[] {
  const term = search.trim().toLowerCase();
  return groups.filter((g) => {
    if (filter === 'active' && !g.isActive) return false;
    if (filter === 'disabled' && g.isActive) return false;
    if (filter === 'noAdmin' && g.adminId) return false;
    return !term || has(g.name, term) || has(g.adminName, term);
  });
}

export const groupKpis = (groups: GroupRow[]) => ({
  total: groups.length,
  active: groups.filter((g) => g.isActive).length,
  disabled: groups.filter((g) => !g.isActive).length,
  noAdmin: groups.filter((g) => !g.adminId).length,
  members: groups.reduce((n, g) => n + g.membersCount, 0),
});

export function filterAdmins(admins: AdminRow[], search: string): AdminRow[] {
  const term = search.trim().toLowerCase();
  return term ? admins.filter((a) => has(a.fullName, term) || has(a.email, term) || has(a.administeredGroupName, term)) : admins;
}

/** SetDataRowLimitDto: a whole number ≥ 0, or unlimited (null). */
export function rowLimitFrom(text: string, unlimited: boolean): { value: number | null } | { problem: string } {
  if (unlimited) return { value: null };
  const t = text.trim();
  if (!/^\d+$/.test(t)) return { problem: 'الحد لازم يكون رقماً صحيحاً صفراً أو أكثر.' };
  return { value: Number(t) };
}

export const rowLimitText = (limit: number | null) => (limit === null ? 'غير محدود' : `${limit.toLocaleString('en-US')} صف`);

export const BROADCAST_TITLE = 200;
export const BROADCAST_MESSAGE = 1000;
/** BroadcastNotificationDto: without a title the server puts the app's name. */
export type Broadcast = { title?: string; message: string };

export function broadcastFrom(title: string, message: string): { body: Broadcast } | { problem: string } {
  const t = title.trim();
  const m = message.trim();
  if (!m) return { problem: 'اكتب نص الإشعار.' };
  if (t.length > BROADCAST_TITLE) return { problem: `عنوان الإشعار لا يزيد عن ${BROADCAST_TITLE} حرف.` };
  if (m.length > BROADCAST_MESSAGE) return { problem: `نص الإشعار لا يزيد عن ${BROADCAST_MESSAGE} حرف.` };
  return { body: t ? { title: t, message: m } : { message: m } };
}
