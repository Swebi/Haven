// The landing's demo, all local: the landing makes no API calls. Vendors are obviously
// fictional and must never be real merchant names or anyone's real data. Amounts are decimal
// strings, formatted like the app's (formatAmount), never floats.

export interface DemoRow {
  id: string;
  vendor: string;
  amount: string;
  /** What the bank alert email's subject said before Haven parsed it. */
  subject: string;
}

export const DEMO_ROWS: readonly DemoRow[] = [
  {
    id: 'r1',
    vendor: 'Snack Shack Inc',
    amount: '20.00',
    subject: 'You have done a UPI txn. Check details!',
  },
  {
    id: 'r2',
    vendor: 'Brew & Bite',
    amount: '40.00',
    subject: 'You have done a UPI txn. Check details!',
  },
  {
    id: 'r3',
    vendor: 'Snack Shack Inc',
    amount: '65.00',
    subject: 'You have done a UPI txn. Check details!',
  },
];

export interface DemoCategory {
  id: string;
  /** A category name, so Title Case. */
  name: string;
  /** The key a category stores in Category.icon (iconMap.ts); see DemoGlyph. */
  icon: 'coffee' | 'cookie' | 'egg';
}

/** Tea & Coffee and Snacks are the real system subcategories and icons; Breakfast is demo-only. */
export const DEMO_CATEGORIES: readonly DemoCategory[] = [
  { id: 'tea-coffee', name: 'Tea & Coffee', icon: 'coffee' },
  { id: 'snacks', name: 'Snacks', icon: 'cookie' },
  { id: 'breakfast', name: 'Breakfast', icon: 'egg' },
];
