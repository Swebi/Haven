import { z } from 'zod';
import { todayIst } from './day.js';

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

/** YYYY-MM for today in IST (the one calendar lives in `day.ts`). */
export function currentMonth(): string {
  return todayIst().slice(0, 7);
}

/** "2026-01" shifted by -1 -> "2025-12". */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
