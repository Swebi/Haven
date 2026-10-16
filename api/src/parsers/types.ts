export type Direction = 'DEBIT' | 'CREDIT';

/** What a parser extracts from one bank alert. Amount is a plain decimal string ("1250.50"). */
export interface ParsedTransaction {
  direction: Direction;
  amount: string;
  accountLast4: string;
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
