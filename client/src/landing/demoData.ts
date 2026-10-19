// The sorting room's demo, all local: the landing makes no API calls. Vendors are obviously
// fictional and must never be real merchant names or anyone's real data. Amounts are decimal
// strings shown as written, never floats.

export type TrayId = 'food' | 'transport' | 'bills';

export interface Tray {
  id: TrayId;
  /** A label in the drawing, so lowercase. */
  label: string;
}

export const TRAYS: readonly Tray[] = [
  { id: 'food', label: 'food & drinks' },
  { id: 'transport', label: 'transport' },
  { id: 'bills', label: 'bills' },
];

export interface Envelope {
  id: string;
  /** A name, so proper case. */
  vendor: string;
  /** Display amount, Indian grouping, as the app prints it. */
  amount: string;
  /** Where it belongs (auto-play uses it; the visitor may sort anywhere). */
  tray: TrayId;
}

/** In queue order: the first one waits nearest the gate. */
export const ENVELOPES: readonly Envelope[] = [
  { id: 'e1', vendor: 'Snack Shack Inc', amount: '₹20.00', tray: 'food' },
  { id: 'e2', vendor: 'Brew & Bite', amount: '₹40.00', tray: 'food' },
  { id: 'e3', vendor: 'City Metro', amount: '₹35.00', tray: 'transport' },
  { id: 'e4', vendor: 'Snack Shack Inc', amount: '₹65.00', tray: 'food' },
  { id: 'e5', vendor: 'Power Co', amount: '₹1,240.00', tray: 'bills' },
];

/** The background texture's payment strings (fictional, like everything here). */
export const TEXTURE_STRINGS: readonly string[] = [
  'upi 40.00 brew & bite',
  '20.00 snack shack inc',
  '35.00 city metro',
  '1,240.00 power co',
  'upi 65.00 snack shack inc',
  '12.50 corner kiosk',
  'upi 90.00 noodle bar',
  '220.00 paper & ink',
  '35.00 city metro',
  'upi 8.00 tea stall',
];
