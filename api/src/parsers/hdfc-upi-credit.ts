import { toMerchantKey } from '../lib/text.js';
import { normalizeAmount, parseDmy } from './dates.js';
import { sanitizeLast4 } from './sanitize.js';
import type { Parser } from './types.js';

/*
 * HDFC Bank UPI credit alert, e.g.
 *   Rs.1500.00 has been successfully credited to your HDFC Bank account ending in 1234.
 *   Transaction Details: a. Date: 04-10-26 b. Sender: Jane Doe (VPA: jane@oksbi)
 *   c. UPI Reference No.: 100000000005
 * Input is already whitespace-collapsed.
 */
const PATTERN = new RegExp(
  [
    String.raw`Rs\.?\s?(?<amount>\d[\d,]*(?:\.\d{1,2})?)`,
    String.raw`\s(?:is|has been)\s(?:successfully\s)?credited\sto\syour\sHDFC\sBank\saccount\sending\s(?:in\s)?(?<account>[X*x]*\d+)`,
    String.raw`.*?Date:\s(?<dd>\d{2})-(?<mm>\d{2})-(?<yy>\d{2}|\d{4})`,
    String.raw`\sb\.\sSender:\s(?<sender>.+?)\s\(VPA:\s(?<vpa>[^)\s]+)\)`,
    String.raw`(?:\sc\.\sUPI\sReference\sNo\.?:?\s?(?<ref>\d{6,}))?`,
  ].join(''),
  'i',
);

export const hdfcUpiCredit: Parser = {
  id: 'hdfc-upi-credit',
  parse(text) {
    const groups = PATTERN.exec(text)?.groups;
    if (!groups) return null;

    const { amount, account, vpa, sender, dd, mm, yy, ref } = groups;
    if (!amount || !vpa || !sender || !dd || !mm || !yy) return null;

    const txnDate = parseDmy(dd, mm, yy);
    const normalizedAmount = normalizeAmount(amount);
    const cleanSender = sender.trim();
    const last4 = sanitizeLast4(account);
    if (!txnDate || !normalizedAmount || !cleanSender) return null;

    return {
      direction: 'CREDIT',
      amount: normalizedAmount,
      bank: 'hdfc',
      instrument: 'ACCOUNT',
      last4,
      vpa,
      merchant: cleanSender,
      merchantKey: toMerchantKey(cleanSender),
      txnDate,
      upiRef: ref ?? null,
    };
  },
};
