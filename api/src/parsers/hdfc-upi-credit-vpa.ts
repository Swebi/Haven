import { toMerchantKey } from '../lib/text.js';
import { normalizeAmount, parseDmy } from './dates.js';
import { sanitizeLast4 } from './sanitize.js';
import type { Parser } from './types.js';

/*
 * HDFC Bank "Account update" UPI credit alert, e.g.
 *   Rs. 45.00 is successfully credited to your account **1234 by VPA jane@okicici Jane Doe
 *   on 05-05-26. Your UPI transaction reference number is 100000000004.
 * The sender name is sometimes absent; the VPA stands in for it.
 * Input is already whitespace-collapsed.
 */
const PATTERN = new RegExp(
  [
    String.raw`Rs\.?\s?(?<amount>\d[\d,]*(?:\.\d{1,2})?)`,
    String.raw`\s(?:is|has been)\s(?:successfully\s)?credited\sto\syour\saccount\s(?<account>[X*x]*\d+)`,
    String.raw`\sby\sVPA\s(?<vpa>\S+?)(?:\s(?<sender>.+?))?`,
    String.raw`\son\s(?<dd>\d{2})-(?<mm>\d{2})-(?<yy>\d{2}|\d{4})\.?`,
    String.raw`(?:\sYour\sUPI\stransaction\sreference\s(?:no|number)\.?\s?:?\s?(?:is\s)?(?<ref>\d{6,}))?`,
  ].join(''),
  'i',
);

export const hdfcUpiCreditVpa: Parser = {
  id: 'hdfc-upi-credit-vpa',
  parse(text) {
    const groups = PATTERN.exec(text)?.groups;
    if (!groups) return null;

    const { amount, account, vpa, sender, dd, mm, yy, ref } = groups;
    if (!amount || !vpa || !dd || !mm || !yy) return null;

    const txnDate = parseDmy(dd, mm, yy);
    const normalizedAmount = normalizeAmount(amount);
    const cleanSender = (sender ?? vpa).trim();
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
