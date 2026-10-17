import { toMerchantKey } from '../lib/text.js';
import { normalizeAmount, parseDmyMonthName } from './dates.js';
import { sanitizeLast4 } from './sanitize.js';
import type { Parser } from './types.js';

/*
 * HDFC Bank account credit alert (bank transfer, not UPI), e.g.
 *   You have received a credit in your HDFC Bank account. Details of the transaction:
 *   Amount received: INR 43,800.00 Account: XX1234 Date: 30-SEP-2026
 *   Reference Details: FT-ABCINT01 - 1234567890 - - XXXXXXXXXX8765 - ACME HEALTH LIMITED
 *   Available Balance: INR 3,07,168.88
 * The remitter is the last " - " segment of the reference details. There is no UPI reference,
 * so upiRef is null and the account stands in for the VPA.
 * Input is already whitespace-collapsed.
 */
const PATTERN = new RegExp(
  [
    String.raw`Amount\sreceived:\sINR\s(?<amount>\d[\d,]*(?:\.\d{1,2})?)`,
    String.raw`\sAccount:\s(?<account>[X*x]*\d+)`,
    String.raw`\sDate:\s(?<dd>\d{1,2})-(?<mon>[A-Za-z]{3,9})-(?<yyyy>\d{4})`,
    String.raw`\sReference\sDetails:\s(?:.*\s-\s)?(?<remitter>[^-]+?)`,
    String.raw`(?:\sAvailable\sBalance:|$)`,
  ].join(''),
  'i',
);

export const hdfcAccountCredit: Parser = {
  id: 'hdfc-account-credit',
  parse(text) {
    const groups = PATTERN.exec(text)?.groups;
    if (!groups) return null;

    const { amount, account, dd, mon, yyyy, remitter } = groups;
    if (!amount || !dd || !mon || !yyyy || !remitter) return null;

    const txnDate = parseDmyMonthName(dd, mon, yyyy);
    const normalizedAmount = normalizeAmount(amount);
    const cleanRemitter = remitter.trim();
    const last4 = sanitizeLast4(account);
    if (!txnDate || !normalizedAmount || !cleanRemitter) return null;

    return {
      direction: 'CREDIT',
      amount: normalizedAmount,
      bank: 'hdfc',
      instrument: 'ACCOUNT',
      last4,
      vpa: last4 ? `account ending ${last4}` : 'bank account',
      merchant: cleanRemitter,
      merchantKey: toMerchantKey(cleanRemitter),
      txnDate,
      upiRef: null,
    };
  },
};
