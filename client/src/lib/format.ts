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

/** "2026-10" -> "oct 2026" for compact mono chrome. */
export function formatMonthShort(month: string): string {
  return monthDate(month)
    .toLocaleString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    .toLowerCase();
}

/** "2026-10-14" -> "14 Oct" */
export function formatDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  });
}

/** YYYY-MM for the browser's current month. */
export function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** The current month and the n-1 months before it, newest first. */
export function recentMonths(n: number): string[] {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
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
