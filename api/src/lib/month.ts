import { z } from 'zod';
import { shiftMonth } from './calendar.js';
import { todayIst } from './day.js';

export { shiftMonth };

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
