import { countDays, countHours, countMinutes, remainingText, subscriptionStatus } from '@/features/account/subscription';

const NOW = new Date('2026-12-05T10:00:00Z');
const later = (ms: number) => new Date(NOW.getTime() + ms).toISOString();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

describe('Arabic counts', () => {
  it.each([
    [1, 'يوم واحد'],
    [2, 'يومان'],
    [3, '3 أيام'],
    [10, '10 أيام'],
    [11, '11 يوماً'],
    [100, '100 يوم'],
  ])('%i days → %s', (n, text) => expect(countDays(n)).toBe(text));

  it.each([
    [1, 'ساعة واحدة'],
    [2, 'ساعتان'],
    [5, '5 ساعات'],
    [23, '23 ساعة'],
  ])('%i hours → %s', (n, text) => expect(countHours(n)).toBe(text));

  it.each([
    [1, 'دقيقة واحدة'],
    [2, 'دقيقتان'],
    [7, '7 دقائق'],
    [45, '45 دقيقة'],
  ])('%i minutes → %s', (n, text) => expect(countMinutes(n)).toBe(text));
});

describe('remainingText', () => {
  it('uses the two biggest units', () => {
    expect(remainingText(3 * DAY + 5 * HOUR + 20 * 60_000)).toBe('3 أيام و5 ساعات');
    expect(remainingText(2 * HOUR + 1 * 60_000)).toBe('ساعتان ودقيقة واحدة');
    expect(remainingText(DAY)).toBe('يوم واحد');
    expect(remainingText(30_000)).toBe('أقل من دقيقة');
  });
});

describe('subscriptionStatus', () => {
  it('is unlimited without an expiry', () => {
    expect(subscriptionStatus(null, NOW)).toEqual({ kind: 'unlimited' });
  });

  it('is expired once the date has passed', () => {
    expect(subscriptionStatus(later(-1000), NOW)).toEqual({ kind: 'expired', expiresAt: later(-1000) });
  });

  it('warns at 4 days or less', () => {
    expect(subscriptionStatus(later(4 * DAY), NOW)).toMatchObject({ kind: 'endingSoon', remaining: '4 أيام' });
    expect(subscriptionStatus(later(2 * HOUR), NOW)).toMatchObject({ kind: 'endingSoon', remaining: 'ساعتان' });
  });

  it('is simply active with more time left', () => {
    expect(subscriptionStatus(later(4 * DAY + 60_000), NOW)).toEqual({ kind: 'active', expiresAt: later(4 * DAY + 60_000), remaining: '4 أيام ودقيقة واحدة' });
  });

  it('reads the server date as UTC', () => {
    expect(subscriptionStatus('2026-12-05T09:59:00', NOW).kind).toBe('expired');
  });
});
