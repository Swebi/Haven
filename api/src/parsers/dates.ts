/**
 * dd-mm-yy or dd-mm-yyyy -> YYYY-MM-DD. Two-digit years are 20yy.
 * Returns null for impossible dates such as 31-02-26.
 */
export function parseDmy(day: string, month: string, year: string): string | null {
  const y = year.length === 2 ? 2000 + Number(year) : Number(year);
  const m = Number(month);
  const d = Number(day);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return null;
  }
  return date.toISOString().slice(0, 10);
}

/** "1,250.5" -> "1250.50" without going through floats. Null for zero or malformed values. */
export function normalizeAmount(raw: string): string | null {
  const [intPart = '', fracPart = ''] = raw.replace(/,/g, '').split('.');
  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(fracPart)) return null;
  const value = `${BigInt(intPart).toString()}.${fracPart.padEnd(2, '0')}`;
  return /[1-9]/.test(value) ? value : null;
}

const MONTH_ABBREVIATIONS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** dd, month name ("SEP", "Sep", "September") and yyyy -> YYYY-MM-DD. Null for unknown names or impossible dates. */
export function parseDmyMonthName(day: string, monthName: string, year: string): string | null {
  const index = MONTH_ABBREVIATIONS.indexOf(monthName.slice(0, 3).toLowerCase());
  return index < 0 ? null : parseDmy(day, String(index + 1), year);
}
