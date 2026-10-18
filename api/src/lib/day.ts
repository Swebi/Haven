import { z } from 'zod';

/**
 * Haven's ONE calendar. Days are YYYY-MM-DD in Asia/Kolkata (there is no per-user timezone
 * yet; the alerts are Indian). Nothing else may turn an instant into a day.
 *
 * - `Transaction.txnDate` is already an IST calendar day: the parsers copy the date the bank
 *   printed in the alert. Group and filter on it directly.
 * - Instants (now, Gmail's receivedAt) become days only through `istDay`, so 23:50 IST and
 *   00:10 IST land on different days.
 * - A range `{ from, to }` is inclusive at both ends: `to` runs through the end of that IST day.
 */
export const TIME_ZONE = 'Asia/Kolkata';

const IST_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The IST calendar day an instant falls on. */
export function istDay(instant: Date): string {
  return IST_DAY.format(instant);
}

/** Today in IST. */
export function todayIst(): string {
  return istDay(new Date());
}

/** A real calendar day (rejects 2026-02-31). */
export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export const dayParam = z.string().refine(isDay, 'Dates must look like YYYY-MM-DD.');

/** "2026-10-31" + 1 -> "2026-11-01". Pure calendar arithmetic on day strings. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** A day as the value Prisma compares a @db.Date column with. */
export function dayToDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

/** [from, to + 1 day) for @db.Date comparisons: `to` is inclusive through its whole IST day. */
export function dayRange(from: string, to: string): { gte: Date; lt: Date } {
  return { gte: dayToDate(from), lt: dayToDate(addDays(to, 1)) };
}

/**
 * `?from=&to=` for every range endpoint. Reversed ranges are rejected; `to` may not pass today
 * (IST), and a range may not start after it.
 */
export const rangeQuery = z
  .object({ from: dayParam, to: dayParam })
  .refine((r) => r.from <= r.to, 'The range must start on or before the day it ends.')
  .transform((r) => {
    const today = todayIst();
    return { from: r.from, to: r.to > today ? today : r.to };
  })
  .refine((r) => r.from <= r.to, 'The range cannot start after today.');

/** The last day of the month `day` falls in. */
export function endOfMonthDay(day: string): string {
  const d = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

/** A calendar month as a range, `to` clamped to today (so this month means month to date). */
export function monthDays(month: string, today: string): { from: string; to: string } {
  const from = `${month}-01`;
  const end = endOfMonthDay(from);
  return { from, to: end > today ? today : end };
}

/** Exactly one calendar month (this month counts up to today). The client's `isMonthRange`. */
export function isMonthRange(r: { from: string; to: string }, today: string): boolean {
  const m = monthDays(r.from.slice(0, 7), today);
  return r.from.endsWith('-01') && r.from === m.from && r.to === m.to;
}

/**
 * The page's default range, the client's `defaultRange`: this month, or the newest month with
 * payments if this one has none yet. `months` is newest first.
 */
export function defaultRange(today: string, months: string[]): { from: string; to: string } {
  const current = today.slice(0, 7);
  const month = months.includes(current) ? current : (months[0] ?? current);
  return monthDays(month, today);
}
