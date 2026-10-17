import { toMerchantKey } from '../lib/text.js';
import { normalizeAmount, parseDmy } from './dates.js';
import { sanitizeLast4 } from './sanitize.js';
import type { Parser } from './types.js';

/*
 * HDFC Bank UPI debit alert, "from account" template, e.g.
 *   Rs.80.00 has been debited from account 1234 to VPA john.doe@ybl JOHN DOE
 *   on 05-05-26. Your UPI transaction reference number is 100000000006.
 * The payee name is sometimes absent (the VPA stands in for it). Some alerts name a masked
 * account instead of a VPA ("to account **4573 on 29-11-24.Your UPI ...").
 * Input is already whitespace-collapsed.
 */
const PATTERN = new RegExp(
  [
    String.raw`Rs\.?\s?(?<amount>\d[\d,]*(?:\.\d{1,2})?)`,
    String.raw`\s(?:is|has been)\sdebited\sfrom\saccount\s(?<from>[X*x]*\d+)`,
    String.raw`\sto\s(?:VPA\s(?<vpa>\S+?)(?:\s(?<payee>.+?))?|account\s(?<account>\*+\d*))`,
    String.raw`\son\s(?<dd>\d{2})-(?<mm>\d{2})-(?<yy>\d{2}|\d{4})\.?`,
    String.raw`(?:\s?Your\sUPI\stransaction\sreference\s(?:no|number)\.?\s?:?\s?(?:is\s)?(?<ref>\d{6,}))?`,
  ].join(''),
  'i',
);

export const hdfcUpiDebitAccount: Parser = {
  id: 'hdfc-upi-debit-account',
  parse(text) {
    const groups = PATTERN.exec(text)?.groups;
    if (!groups) return null;

    const { amount, from, vpa, payee, account, dd, mm, yy, ref } = groups;
    if (!amount || !dd || !mm || !yy) return null;

    const last4 = sanitizeLast4(from);
    // The payee's account: only its last 4 digits, never the whole number.
    const accountDigits = sanitizeLast4(account);
    const merchant = (
      payee ??
      vpa ??
      (accountDigits ? `account ending ${accountDigits}` : 'unknown account')
    ).trim();
    const txnDate = parseDmy(dd, mm, yy);
    const normalizedAmount = normalizeAmount(amount);
    if (!txnDate || !normalizedAmount || !merchant) return null;

    return {
      direction: 'DEBIT',
      amount: normalizedAmount,
      bank: 'hdfc',
      instrument: 'ACCOUNT',
      last4,
      vpa: vpa ?? merchant,
      merchant,
      merchantKey: toMerchantKey(merchant),
      txnDate,
      upiRef: ref ?? null,
    };
  },
};
