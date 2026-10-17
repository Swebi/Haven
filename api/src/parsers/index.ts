import { hdfcAccountCredit } from './hdfc-account-credit.js';
import { hdfcAccountAlerts } from './hdfc-account-alerts.js';
import { hdfcCardDebit } from './hdfc-card-debit.js';
import { hdfcDebitCard } from './hdfc-debit-card.js';
import { hdfcUpiCredit } from './hdfc-upi-credit.js';
import { hdfcUpiCreditVpa } from './hdfc-upi-credit-vpa.js';
import { hdfcUpiDebit } from './hdfc-upi-debit.js';
import { hdfcUpiDebitAccount } from './hdfc-upi-debit-account.js';
import { toMerchantKey } from '../lib/text.js';
import { collapseWhitespace, htmlToText } from './html-to-text.js';
import { redactSensitive } from './sanitize.js';
import type { ParsedTransaction, Parser } from './types.js';

export type { Instrument, ParsedTransaction, Parser } from './types.js';
export { htmlToText, collapseWhitespace } from './html-to-text.js';
export { redactSensitive, sanitizeLast4 } from './sanitize.js';

/** Gmail search for the alert senders we know how to parse. */
export const GMAIL_SENDER_QUERY = 'from:(alerts@hdfcbank.bank.in OR alerts@hdfcbank.net)';

/**
 * Parsers run in order and the first match wins.
 * To support a new bank or format: add one file implementing Parser and list it here.
 */
export const parsers: readonly Parser[] = [
  hdfcUpiDebit,
  hdfcUpiCredit,
  hdfcUpiCreditVpa,
  hdfcCardDebit,
  hdfcAccountCredit,
  hdfcUpiDebitAccount,
  hdfcDebitCard,
  hdfcAccountAlerts,
];

export interface ParseResult {
  parser: string;
  transaction: ParsedTransaction;
}

/**
 * Last line of defence for free-text fields copied out of the email (a payee VPA or name can
 * embed a long account number). last4 is already sanitized by the parser.
 */
function redactParsed(t: ParsedTransaction): ParsedTransaction {
  const merchant = redactSensitive(t.merchant);
  return {
    ...t,
    vpa: redactSensitive(t.vpa),
    merchant,
    merchantKey: merchant === t.merchant ? t.merchantKey : toMerchantKey(merchant),
  };
}

/** Already-extracted text in, first match out. */
export function parseText(text: string): ParseResult | null {
  const normalized = collapseWhitespace(text);
  for (const parser of parsers) {
    const transaction = parser.parse(normalized);
    if (transaction) return { parser: parser.id, transaction: redactParsed(transaction) };
  }
  return null;
}

/** An email body (HTML or plain text) in, first match out. */
export function parseEmail(body: { html?: string; text?: string }): ParseResult | null {
  const text = body.html ? htmlToText(body.html) : collapseWhitespace(body.text ?? '');
  return parseText(text);
}
