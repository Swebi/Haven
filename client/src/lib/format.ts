// Formatting helpers. Amounts arrive as decimal strings and are formatted as strings,
// never round-tripped through floats.

/** "1234567.5" -> "12,34,567.50" (Indian digit grouping). */
export function formatAmount(amount: string): string {
  const negative = amount.startsWith('-');
  const [rawInt = '0', rawFrac = ''] = amount.replace(/^-/, '').split('.');
  const frac = rawFrac.padEnd(2, '0').slice(0, 2);
  const int = rawInt.replace(/^0+(?=\d)/, '');
  const last3 = int.slice(-3);
  const rest = int.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}` : last3;
  return `${negative ? '-' : ''}${grouped}.${frac}`;
}

export function formatRupees(amount: string): string {
  return `₹${formatAmount(amount)}`;
}

function monthDate(month: string): Date {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1));
}

/** "2026-10" -> "October 2026" */
export function formatMonth(month: string): string {
  return monthDate(month).toLocaleString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** "2026-10" -> "Oct 2026" for compact mono chrome. */
export function formatMonthShort(month: string): string {
  const name = monthDate(month).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
  // Three letters always: en-GB writes September as "Sept".
  return `${name.slice(0, 3)} ${month.slice(0, 4)}`;
}

/** "2026-10-14" -> "14 Oct" */
export function formatDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  });
}

const TIME = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Asia/Kolkata',
});

const IST_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

/**
 * "7:15 pm" in India time (no per-user timezone yet), lowercase like every other label. The time
 * is when Gmail received the alert, which lands within seconds of the payment. Rows imported by
 * the reparse script only know when the email was re-read, so a timestamp that falls on another
 * day than the payment is not the payment's time: return null and show no time at all.
 */
export function formatTime(timestamp: string | null | undefined, txnDate: string): string | null {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime()) || IST_DAY.format(date) !== txnDate) return null;
  return TIME.format(date).toLowerCase();
}

/** Haven's calendar: the alerts are Indian, so "this month" is the month in India. */
const TIME_ZONE = 'Asia/Kolkata';

/** YYYY-MM for the current month in Asia/Kolkata (the same clock the API uses). */
export function currentMonth(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  return `${y}-${m}`;
}

/** "2026-01" shifted by -1 -> "2025-12". */
export function shiftMonth(month: string, delta: number): string {
  const d = monthDate(month);
  d.setUTCMonth(d.getUTCMonth() + delta);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function isMonth(value: string | null): value is string {
  return value !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** "2026-07" -> "jul" for chart ticks and quiet captions. */
export function formatMonthAbbr(month: string): string {
  // Three letters always: en-GB writes September as "Sept".
  return monthDate(month)
    .toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })
    .slice(0, 3)
    .toLowerCase();
}

/** The current month and the n-1 months before it, newest first. */
export function recentMonths(n: number): string[] {
  const now = currentMonth();
  return Array.from({ length: n }, (_, i) => shiftMonth(now, -i));
}

export function relativeTime(iso: string, now: number): string {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Short words that stay lowercase inside a title-cased vendor name (never the first word). */
const SMALL_WORDS = new Set(['and', 'of', 'the', 'a', 'an', 'in', 'on', 'for', 'to', 'at', 'by']);
/** Acronyms that stay uppercase when an ALL-CAPS vendor name is title-cased. */
const ACRONYMS = new Set([
  'UPI',
  'ATM',
  'HDFC',
  'SBI',
  'ICICI',
  'IRCTC',
  'KFC',
  'LIC',
  'NEFT',
  'IMPS',
]);

/**
 * Vendor names are content, so they read in proper case. Display only: the stored `merchant`
 * and `merchantKey` never change. "AMAZON PAY" -> "Amazon Pay", "BANK OF INDIA" -> "Bank of
 * India", "UPI ATM" stays. A name that already has lowercase letters is left alone.
 */
export function formatVendor(name: string): string {
  if (!/[A-Z]/.test(name) || /[a-z]/.test(name)) return name;
  return name
    .split(/(\s+)/)
    .map((part, i) => {
      if (/^\s+$/.test(part) || part === '') return part;
      const bare = part.replace(/[^A-Z0-9]/g, '');
      if (ACRONYMS.has(bare) || /\d/.test(part)) return part;
      const lower = part.toLowerCase();
      if (i > 0 && SMALL_WORDS.has(lower)) return lower;
      return lower.replace(
        /(^|[-/(&.])([a-z])/g,
        (_, sep: string, c: string) => sep + c.toUpperCase(),
      );
    })
    .join('');
}
