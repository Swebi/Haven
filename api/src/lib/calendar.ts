/**
 * Pure calendar arithmetic on day (YYYY-MM-DD) and month (YYYY-MM) strings. No dependencies,
 * so the demo ledger generator (`data/demo-ledger.ts`) can run in the browser as well as here.
 * `day.ts` and `month.ts` re-export these; import from either.
 */

/** "2026-10-31" + 1 -> "2026-11-01". Pure calendar arithmetic on day strings. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The last day of the month `day` falls in. */
export function endOfMonthDay(day: string): string {
  const d = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

/** "2026-01" shifted by -1 -> "2025-12". */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
