// The browser demo keeps money as whole paise (integers), so sums are exact like the API's
// Decimals, and turns them into the API's two-decimal strings only at the edge.

/** "1,842.50" -> 184250. */
export function parsePaise(amount: string): number {
  const [whole = '0', frac = ''] = amount.replace(/,/g, '').split('.');
  const negative = whole.startsWith('-');
  const paise = Math.abs(Number(whole)) * 100 + Number(`${frac}00`.slice(0, 2));
  return negative ? -paise : paise;
}

/** 184250 -> "1842.50"; -5 -> "-0.05". */
export function formatPaise(paise: number): string {
  const abs = Math.abs(paise);
  return `${paise < 0 ? '-' : ''}${String(Math.floor(abs / 100))}.${String(abs % 100).padStart(2, '0')}`;
}
