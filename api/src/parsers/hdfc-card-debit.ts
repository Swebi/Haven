import { toMerchantKey } from '../lib/text.js';
import { normalizeAmount, parseDmy } from './dates.js';
import type { Parser } from './types.js';

/*
 * HDFC Bank credit card debit alert, e.g.
 *   Rs. 218.00 has been debited from your HDFC Bank Credit Card ending 3579
 *   towards ZEPTO MARKETPLACE PRIV on 07 Oct, 2026 at 14:20:23.
 * Card alerts carry no UPI reference, so upiRef is null and the card stands in for the VPA.
 * Input is already whitespace-collapsed.
 */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const PATTERN = new RegExp(
  [
    String.raw`Rs\.?\s?(?<amount>\d[\d,]*(?:\.\d{1,2})?)`,
    String.raw`\s(?:is|has been)\sdebited\sfrom\syour\sHDFC\sBank\sCredit\sCard\sending\s(?<last4>\d{4})`,
    String.raw`\stowards\s(?<merchant>.+?)`,
    String.raw`\son\s(?<dd>\d{1,2})\s(?<mon>[A-Za-z]{3,9}),?\s(?<yyyy>\d{4})`,
  ].join(''),
  'i',
);

export const hdfcCardDebit: Parser = {
  id: 'hdfc-card-debit',
  parse(text) {
    const groups = PATTERN.exec(text)?.groups;
    if (!groups) return null;

    const { amount, last4, merchant, dd, mon, yyyy } = groups;
    if (!amount || !last4 || !merchant || !dd || !mon || !yyyy) return null;

    const monthIndex = MONTHS.indexOf(mon.slice(0, 3).toLowerCase());
    const txnDate = monthIndex < 0 ? null : parseDmy(dd, String(monthIndex + 1), yyyy);
    const normalizedAmount = normalizeAmount(amount);
    const cleanMerchant = merchant.trim();
    if (!txnDate || !normalizedAmount || !cleanMerchant) return null;

    return {
      direction: 'DEBIT',
      amount: normalizedAmount,
      accountLast4: last4,
      vpa: `card ending ${last4}`,
      merchant: cleanMerchant,
      merchantKey: toMerchantKey(cleanMerchant),
      txnDate,
      upiRef: null,
    };
  },
};
