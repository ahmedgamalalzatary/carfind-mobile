import {
  formatBytes,
  formatDate,
  formatDateTime,
  formatDuration,
  formatNumber,
  formatPercent,
  parseServerDate,
} from '@/lib/format';

// Local-time dates, so the tests pass in any time zone.
const thursdayAfternoon = new Date(2026, 10, 12, 17, 20, 0); // Thu 2026-11-12 17:20:00
const sundayMorning = new Date(2026, 0, 4, 0, 5, 9); // Sun 2026-01-04 00:05:09

describe('formatDateTime', () => {
  it('writes the Arabic 12-hour style with seconds', () => {
    expect(formatDateTime(thursdayAfternoon)).toBe('الخميس، 2026/11/12 - 05:20:00 م');
  });

  it('shows midnight as 12 ص and pads every part', () => {
    expect(formatDateTime(sundayMorning)).toBe('الأحد، 2026/01/04 - 12:05:09 ص');
  });

  it('shows noon as 12 م', () => {
    expect(formatDateTime(new Date(2026, 0, 3, 12, 0, 0))).toBe('السبت، 2026/01/03 - 12:00:00 م');
  });

  it('accepts a server date string', () => {
    const iso = thursdayAfternoon.toISOString();
    expect(formatDateTime(iso)).toBe('الخميس، 2026/11/12 - 05:20:00 م');
  });

  it.each([null, undefined, '', 'not a date'])('returns a dash for %p', (value) => {
    expect(formatDateTime(value)).toBe('—');
  });
});

describe('formatDate', () => {
  it('writes the day name and the date only', () => {
    expect(formatDate(thursdayAfternoon)).toBe('الخميس، 2026/11/12');
  });
});

describe('parseServerDate', () => {
  it('refuses numbers that are not a date, but keeps epoch 0', () => {
    expect(parseServerDate(Number.NaN)).toBeNull();
    expect(parseServerDate(Number.POSITIVE_INFINITY)).toBeNull();
    expect(parseServerDate(0)?.toISOString()).toBe('1970-01-01T00:00:00.000Z');
  });

  it('reads a date without a zone as UTC', () => {
    expect(parseServerDate('2026-11-12T15:20:00')?.toISOString()).toBe('2026-11-12T15:20:00.000Z');
  });

  it('keeps an explicit zone', () => {
    expect(parseServerDate('2026-11-12T15:20:00+02:00')?.toISOString()).toBe('2026-11-12T13:20:00.000Z');
    expect(parseServerDate('2026-11-12T15:20:00.1234567Z')?.toISOString()).toBe('2026-11-12T15:20:00.123Z');
  });

  it('returns null for nothing or garbage', () => {
    expect(parseServerDate(null)).toBeNull();
    expect(parseServerDate('soon')).toBeNull();
  });
});

describe('formatNumber', () => {
  it('adds thousands separators', () => {
    expect(formatNumber(1234567)).toBe('1,234,567');
    expect(formatNumber(-9876)).toBe('-9,876');
    expect(formatNumber(999)).toBe('999');
  });

  it('keeps up to the asked decimals', () => {
    expect(formatNumber(1234.5678, 2)).toBe('1,234.57');
    expect(formatNumber(1234.5, 2)).toBe('1,234.5');
  });

  it('returns a dash for a missing value', () => {
    expect(formatNumber(null)).toBe('—');
    expect(formatNumber(Number.NaN)).toBe('—');
  });
});

describe('formatPercent', () => {
  it('rounds to a whole percent', () => {
    expect(formatPercent(0.456)).toBe('46%');
    expect(formatPercent(1)).toBe('100%');
  });
});

describe('formatBytes', () => {
  it('uses Arabic units', () => {
    expect(formatBytes(512)).toBe('512 بايت');
    expect(formatBytes(1536)).toBe('1.5 ك.ب');
    expect(formatBytes(50 * 1024 * 1024)).toBe('50 م.ب');
    expect(formatBytes(3.25 * 1024 * 1024 * 1024)).toBe('3.3 ج.ب');
  });
});

describe('formatDuration', () => {
  it('writes minutes and seconds, and hours when needed', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(299)).toBe('04:59');
    expect(formatDuration(3725)).toBe('1:02:05');
  });
});
