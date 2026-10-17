import { z } from 'zod';

/** Optional ?accountId= filter. Queries stay scoped by userId, so a foreign id matches nothing. */
export const accountIdParam = z.string().min(1).max(64).optional();

export const monthParam = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must look like YYYY-MM.');

/** [first day of month, first day of next month) as UTC dates, for @db.Date comparisons. */
export function monthRange(month: string): { gte: Date; lt: Date } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) };
}

export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Haven's calendar. There is no per-user timezone yet; the alerts are Indian. */
export const DEFAULT_TIME_ZONE = 'Asia/Kolkata';

/** YYYY-MM for today in `timeZone`. */
export function currentMonth(timeZone = DEFAULT_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  return `${y}-${m}`;
}

/** "2026-01" shifted by -1 -> "2025-12". */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
