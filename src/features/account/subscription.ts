// Subscription state (contract 2). The expiry comes with login and every refresh; null = unlimited.
// The server never blocks an expired user; the app warns: red when expired, amber at 4 days or less.
import { parseServerDate } from '@/lib/format';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
export const WARN_BEFORE_MS = 4 * DAY;

export type SubscriptionStatus =
  | { kind: 'unlimited' }
  | { kind: 'expired'; expiresAt: string }
  | { kind: 'endingSoon'; expiresAt: string; remaining: string }
  | { kind: 'active'; expiresAt: string; remaining: string };

/** Arabic counted noun: 1 and 2 have their own forms, 3–10 plural, 11–99 singular accusative, 100+ singular. */
function counted(n: number, forms: { one: string; two: string; few: string; many: string; hundred: string }): string {
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  const lastTwo = n % 100;
  if (lastTwo >= 3 && lastTwo <= 10) return `${n} ${forms.few}`;
  if (lastTwo >= 11) return `${n} ${forms.many}`;
  return `${n} ${forms.hundred}`;
}

export const countDays = (n: number) =>
  counted(n, { one: 'يوم واحد', two: 'يومان', few: 'أيام', many: 'يوماً', hundred: 'يوم' });
export const countHours = (n: number) =>
  counted(n, { one: 'ساعة واحدة', two: 'ساعتان', few: 'ساعات', many: 'ساعة', hundred: 'ساعة' });
export const countMinutes = (n: number) =>
  counted(n, { one: 'دقيقة واحدة', two: 'دقيقتان', few: 'دقائق', many: 'دقيقة', hundred: 'دقيقة' });

/** "3 أيام و5 ساعات": the two biggest non-zero units. */
export function remainingText(ms: number): string {
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / HOUR);
  const minutes = Math.floor((ms % HOUR) / MINUTE);
  const parts = [
    days ? countDays(days) : null,
    hours ? countHours(hours) : null,
    minutes ? countMinutes(minutes) : null,
  ].filter((p): p is string => p !== null);
  if (!parts.length) return 'أقل من دقيقة';
  return parts.slice(0, 2).join(' و');
}

export function subscriptionStatus(expiresAt: string | null | undefined, now: Date = new Date()): SubscriptionStatus {
  if (!expiresAt) return { kind: 'unlimited' };
  const end = parseServerDate(expiresAt);
  if (!end) return { kind: 'unlimited' };
  const left = end.getTime() - now.getTime();
  if (left <= 0) return { kind: 'expired', expiresAt };
  if (left <= WARN_BEFORE_MS) return { kind: 'endingSoon', expiresAt, remaining: remainingText(left) };
  return { kind: 'active', expiresAt, remaining: remainingText(left) };
}
