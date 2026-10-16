import { toMerchantKey } from '../lib/text.js';
import { normalizeAmount, parseDmy } from './dates.js';
import type { Parser } from './types.js';

/*
 * HDFC Bank UPI debit alert, e.g.
 *   Rs.20.00 is debited from your account ending 1234 towards VPA ***line@ybl (SNACK SHACK INC)
 *   on 14-10-26. UPI transaction reference no.: 100000000007.
 * Input is already whitespace-collapsed.
 */
const PATTERN = new RegExp(
  [
    String.raw`Rs\.?\s?(?<amount>\d[\d,]*(?:\.\d{1,2})?)`,
    String.raw`\s(?:is|has been)\sdebited\sfrom\syour\saccount\sending\s(?<last4>\d{4})`,
    String.raw`\stowards\sVPA\s(?<vpa>\S+)`,
    String.raw`\s\((?<merchant>[^)]*?)\)`,
    String.raw`\son\s(?<dd>\d{2})-(?<mm>\d{2})-(?<yy>\d{2}|\d{4})\.?`,
    String.raw`(?:\s(?:Your\s)?UPI\stransaction\sreference\s(?:no|number)\.?\s?:?\s?(?<ref>\d{6,}))?`,
  ].join(''),
  'i',
);

export const hdfcUpiDebit: Parser = {
  id: 'hdfc-upi-debit',
  parse(text) {
    const groups = PATTERN.exec(text)?.groups;
    if (!groups) return null;

    const { amount, last4, vpa, merchant, dd, mm, yy, ref } = groups;
    if (!amount || !last4 || !vpa || !merchant || !dd || !mm || !yy) return null;

    const txnDate = parseDmy(dd, mm, yy);
    const normalizedAmount = normalizeAmount(amount);
    const cleanMerchant = merchant.trim();
    if (!txnDate || !normalizedAmount || !cleanMerchant) return null;

    return {
      direction: 'DEBIT',
      amount: normalizedAmount,
      accountLast4: last4,
      vpa,
      merchant: cleanMerchant,
      merchantKey: toMerchantKey(cleanMerchant),
      txnDate,
      upiRef: ref ?? null,
    };
  },
};
