// Haven's ONE calendar on the client (the API's twin is api/src/lib/day.ts). Days are
// YYYY-MM-DD strings in Asia/Kolkata; there is no per-user timezone yet. Nothing else may turn
// an instant into a day, and no component does its own date logic.
//
// - A payment's `txnDate` is already an IST day (the date the bank printed in the alert).
// - Instants (now, `receivedAt`) become days only through `istDay`, so 23:50 IST and
//   00:10 IST land on different days whatever the browser's own timezone is.
// - date-fns and react-day-picker work on local Date objects. `toLocalDate` / `fromLocalDate`
//   carry a day string across as local midnight and back, so no UTC shift can creep in.

export const TIME_ZONE = 'Asia/Kolkata';

const IST_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The IST calendar day an instant falls on. */
export function istDay(instant: Date | string): string {
  return IST_DAY.format(typeof instant === 'string' ? new Date(instant) : instant);
}

/** Today in IST. */
export function todayIst(): string {
  return istDay(new Date());
}

/** A real calendar day (rejects 2026-02-31). */
export function isDay(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function parts(day: string): [number, number, number] {
  return day.split('-').map(Number) as [number, number, number];
}

/** A day as local midnight, for date-fns and the calendar. */
export function toLocalDate(day: string): Date {
  const [y, m, d] = parts(day);
  return new Date(y, m - 1, d);
}

/** A local Date (from date-fns or the calendar) back to its day. */
export function fromLocalDate(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** "2026-10-31" + 1 -> "2026-11-01". */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (0 when equal). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Monday 0 ... Sunday 6. */
export function weekdayMon0(day: string): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** The last day of the day's month. */
export function endOfMonthDay(day: string): string {
  const [y, m] = parts(day);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

/** "oct" (three letters always, lowercase like every label). */
export function monthAbbr(day: string): string {
  return (MONTHS[parts(day)[1] - 1] ?? '').slice(0, 3);
}

/** "2026-10-14" -> "14 oct", with the year when it is not this year. */
export function formatDayShort(day: string, today = todayIst()): string {
  const [y, , d] = parts(day);
  return `${d} ${monthAbbr(day)}${day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${y}`}`;
}

/** "2026-10-14" -> "14 october" (aria labels). */
export function formatDayLong(day: string): string {
  const [, m, d] = parts(day);
  return `${d} ${MONTHS[m - 1] ?? ''}`;
}

/** An inclusive range of IST days. */
export interface DayRange {
  from: string;
  to: string;
}

export function inRange(day: string, range: DayRange): boolean {
  return day >= range.from && day <= range.to;
}
