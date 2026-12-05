// Arabic display formats (contract 0): dates in 12-hour style with seconds, e.g.
// `الخميس، 2026/11/12 - 05:20:00 م`, numbers with thousands separators. Written by hand instead of
// Intl, so the output is the same on every phone and engine.

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'] as const;
const EMPTY = '—';

export type DateInput = Date | string | number | null | undefined;

const pad = (n: number, size = 2) => String(n).padStart(size, '0');

/**
 * Reads a date from the server. The backend stores UTC; a value without a zone is read as UTC,
 * never as the phone's local time. Returns null for nothing or garbage.
 */
export function parseServerDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  let text = value.trim();
  // .NET sends up to 7 fraction digits; JavaScript reads 3.
  text = text.replace(/(\.\d{3})\d+/, '$1');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(text)) text += 'Z';
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

function datePart(date: Date): string {
  return `${DAYS[date.getDay()]}، ${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())}`;
}

function timePart(date: Date): string {
  const hours = date.getHours();
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${pad(h12)}:${pad(date.getMinutes())}:${pad(date.getSeconds())} ${hours < 12 ? 'ص' : 'م'}`;
}

/** `الخميس، 2026/11/12 - 05:20:00 م`, in the phone's time zone. */
export function formatDateTime(value: DateInput): string {
  const date = parseServerDate(value);
  return date ? `${datePart(date)} - ${timePart(date)}` : EMPTY;
}

/** `الخميس، 2026/11/12` */
export function formatDate(value: DateInput): string {
  const date = parseServerDate(value);
  return date ? datePart(date) : EMPTY;
}

/** `1,234,567`; up to `decimals` digits after the point, without trailing zeros. */
export function formatNumber(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EMPTY;
  const factor = 10 ** decimals;
  const rounded = Math.round(Math.abs(value) * factor) / factor;
  const [whole = '0', fraction] = String(rounded).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${value < 0 && rounded !== 0 ? '-' : ''}${grouped}${fraction ? `.${fraction}` : ''}`;
}

/** 0.456 → `46%` */
export function formatPercent(fraction: number | null | undefined): string {
  if (fraction === null || fraction === undefined || !Number.isFinite(fraction)) return EMPTY;
  return `${formatNumber(fraction * 100)}%`;
}

const UNITS = ['بايت', 'ك.ب', 'م.ب', 'ج.ب'] as const;

/** File sizes: `512 بايت`, `1.5 ك.ب`, `50 م.ب`. */
export function formatBytes(bytes: number): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${formatNumber(value, unit === 0 ? 0 : 1)} ${UNITS[unit]}`;
}

/** Seconds as `04:59`, or `1:02:05` past an hour. */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
