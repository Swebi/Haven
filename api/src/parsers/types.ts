export type Direction = 'DEBIT' | 'CREDIT';

/** Mirrors the Prisma InstrumentKind enum. */
export type Instrument = 'ACCOUNT' | 'CREDIT_CARD' | 'DEBIT_CARD';

/** What a parser extracts from one bank alert. Amount is a plain decimal string ("1250.50"). */
export interface ParsedTransaction {
  direction: Direction;
  amount: string;
  /** Bank id, e.g. "hdfc" (see client/src/lib/banks.ts). */
  bank: string;
  instrument: Instrument;
  /** Exactly 4 digits from sanitizeLast4, or null when the alert carries none. Never more. */
  last4: string | null;
  vpa: string;
  merchant: string;
  merchantKey: string;
  /** Calendar date of the transaction, YYYY-MM-DD. The alerts carry no time. */
  txnDate: string;
  upiRef: string | null;
}

export interface Parser {
  /** Stable identifier, e.g. "hdfc-upi-debit". */
  id: string;
  /** Receives whitespace-collapsed plain text. Returns null when the email is not this format. */
  parse(text: string): ParsedTransaction | null;
}
