import { api } from './api';
import { accountLabel } from './banks';
import { listQuery, type View } from './ledgerStore';
import type { DayRange } from './day';
import type { Transaction } from './types';

/** Rows per request: the API's largest page, so a long range is a handful of requests. */
const PAGE = 500;

interface ListPage {
  transactions: Transaction[];
  nextCursor: string | null;
}

const BOM = String.fromCharCode(0xfeff);

const HEADER = [
  'Date',
  'Vendor',
  'UPI ID',
  'Direction',
  'Amount (INR)',
  'Category',
  'Group',
  'Account',
  'UPI ref',
  'Note',
];

/** One CSV cell. Quoted when needed; a leading = + - @ is defused so Excel never runs it. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function row(t: Transaction): string[] {
  return [
    t.txnDate,
    t.merchant,
    t.vpa,
    t.direction === 'CREDIT' ? 'Credit' : 'Debit',
    // The decimal string as the API sent it: a spreadsheet reads it as a number.
    t.amount,
    t.category?.name ?? '',
    t.category?.group?.name ?? '',
    t.account ? accountLabel(t.account) : '',
    t.upiRef ?? '',
    t.note ?? '',
  ];
}

/** Every row of the table as it is filtered and sorted now, not only the pages scrolled to. */
export async function fetchAllTransactions(
  view: View & { range: DayRange },
  signal?: AbortSignal,
): Promise<Transaction[]> {
  const base = `/transactions?${listQuery(view)}&limit=${String(PAGE)}`;
  const out: Transaction[] = [];
  const seen = new Set<string>();
  let cursor: string | null = null;
  do {
    const page: ListPage = await api<ListPage>(
      cursor ? `${base}&cursor=${encodeURIComponent(cursor)}` : base,
      { signal },
    );
    for (const t of page.transactions) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      out.push(t);
    }
    cursor = page.nextCursor;
  } while (cursor);
  return out;
}

/** The rows as CSV. The BOM makes Excel read it as UTF-8; Sheets and Numbers ignore it. */
export function toCsv(transactions: Transaction[]): string {
  const lines = [HEADER, ...transactions.map(row)].map((r) => r.map(cell).join(','));
  return `${BOM}${lines.join('\r\n')}\r\n`;
}

/** Saves text as a file through a temporary link. */
export function downloadFile(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

/** "haven-payments-2026-10-01-to-2026-10-31.csv" (one day: "haven-payments-2026-10-14.csv"). */
export function exportFileName(range: DayRange, day: string | null): string {
  const span = day ?? (range.from === range.to ? range.from : `${range.from}-to-${range.to}`);
  return `haven-payments-${span}.csv`;
}
