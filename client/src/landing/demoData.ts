// The sorting room's demo, all local: the landing makes no API calls. Vendors are obviously
// fictional and must never be real merchant names or anyone's real data. Amounts are display
// strings, written as the app prints them, never floats.

export interface Tray {
  /** A label in the drawing, so lowercase. */
  label: string;
}

export const TRAYS: readonly Tray[] = [
  { label: 'food & drinks' },
  { label: 'transport' },
  { label: 'bills' },
];

/** A vendor (a name, so proper case) and the tray its payments belong in. */
const VENDORS = {
  brew: { name: 'Brew & Bite', tray: 0 },
  snack: { name: 'Snack Shack Inc', tray: 0 },
  tea: { name: 'Tea Stall', tray: 0 },
  metro: { name: 'City Metro', tray: 1 },
  cab: { name: 'Quick Cab', tray: 1 },
  power: { name: 'Power Co', tray: 2 },
} as const;

export interface Payment {
  vendor: string;
  amount: string;
  tray: number;
}

const pay = (v: keyof typeof VENDORS, amount: string): Payment => ({
  vendor: VENDORS[v].name,
  amount,
  tray: VENDORS[v].tray,
});

/**
 * The loop's arrivals, one every 2.4s, so the whole sequence takes about 30s and then repeats
 * (the remembered rules start over with it). Each vendor appears twice per pass: the first time
 * it is tagged by hand ("→ food & drinks"), the second time by the remembered rule ("→ auto").
 */
export const SEQUENCE: readonly Payment[] = [
  pay('brew', '₹40.00'),
  pay('metro', '₹35.00'),
  pay('snack', '₹20.00'),
  pay('brew', '₹55.00'),
  pay('power', '₹1,240.00'),
  pay('snack', '₹65.00'),
  pay('cab', '₹180.00'),
  pay('metro', '₹35.00'),
  pay('tea', '₹8.00'),
  pay('snack', '₹30.00'),
  pay('cab', '₹220.00'),
  pay('tea', '₹12.00'),
];

/**
 * The composed frame: what the prerendered page shows, what the loop starts from, and all that
 * reduced motion shows. The queue (first in line nearest the gate) is the start of SEQUENCE;
 * the trays hold a few earlier payments. None of these count as sorted.
 */
export const QUEUED = 3;
export const PREFILLED: readonly (readonly Payment[])[] = [
  [pay('tea', '₹10.00'), pay('brew', '₹60.00')],
  [pay('cab', '₹150.00')],
  [pay('power', '₹980.00')],
];

/** The background texture's payment strings (fictional, like everything here). */
export const TEXTURE_STRINGS: readonly string[] = [
  'upi 40.00 brew & bite',
  '20.00 snack shack inc',
  '35.00 city metro',
  '1,240.00 power co',
  'upi 65.00 snack shack inc',
  '180.00 quick cab',
  'upi 8.00 tea stall',
  '55.00 brew & bite',
];
