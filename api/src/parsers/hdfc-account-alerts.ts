import { toMerchantKey } from '../lib/text.js';
import { normalizeAmount, parseDmy, parseDmyMonthName } from './dates.js';
import { sanitizeLast4 } from './sanitize.js';
import type { Direction, ParsedTransaction, Parser } from './types.js';

/*
 * HDFC Bank account alerts that are not the UPI "Account update" templates. Each has an amount,
 * the account's last 4 digits, a date and a narration. Templates:
 *   deposit    - The amount credited/received is INR 8,000.00 in your account XX1234 on 31-MAR-2025
 *                on account of XXXXXXXXXX5678-TPT-Gift from Family-MR JOHN DOE Your A/c is at ...
 *   withdrawal - The amount debited/drawn is INR 14,823.00 from your account XX1234 on 16-DEC-2024
 *                on account of UPI-100000000002-abcd...-XXXXXXXXXX4321 Your A/c is at ...
 *   added      - Rs.INR 27,020.00 has been successfully added to your account ending XX1234 from
 *                XXXXXXXXXX5678-TPT-note-MR JOHN DOE on 10-DEC-2025
 *   sent       - Rs.INR 14,910.00 is debited from your account ending XX1234 and credited to
 *                UPI-100000000003-ef01...-XXXXXXXXXX4321 on 20-OCT-2025
 *   imps       - Your A/c xxxxxxxxxx1234 is debited for INR 2,21,250.00 on 05-09-25 and A/c
 *                xxxxxxxx9012 is credited. (IMPS Ref No. 100000000001)
 * The remitter or payee is the last "-" segment of the narration. UPI narrations carry the UPI
 * reference (so the same payment from a UPI alert is not stored twice) and only a masked account.
 * Input is already whitespace-collapsed.
 */
const AMOUNT = String.raw`(?:Rs\.?\s?)?INR\s(?<amount>\d[\d,]*(?:\.\d{1,2})?)`;
const DATE_MON = String.raw`(?<dd>\d{2})-(?<mon>[A-Za-z]{3})-(?<yyyy>\d{4})`;
const DATE_NUM = String.raw`(?<dd>\d{2})-(?<mm>\d{2})-(?<yy>\d{2})`;

interface Template {
  direction: Direction;
  pattern: RegExp;
}

const TEMPLATES: readonly Template[] = [
  {
    direction: 'CREDIT',
    pattern: new RegExp(
      String.raw`amount\scredited/received\sis\s${AMOUNT}\sin\syour\saccount\s(?<account>[X*x]*\d+)` +
        String.raw`\son\s${DATE_MON}\son\saccount\sof\s(?<narration>.+?)\sYour\sA/c\sis\sat`,
      'i',
    ),
  },
  {
    direction: 'DEBIT',
    pattern: new RegExp(
      String.raw`amount\sdebited/drawn\sis\s${AMOUNT}\sfrom\syour\saccount\s(?<account>[X*x]*\d+)` +
        String.raw`\son\s${DATE_MON}\son\saccount\sof\s(?<narration>.+?)\sYour\sA/c\sis\sat`,
      'i',
    ),
  },
  {
    direction: 'CREDIT',
    pattern: new RegExp(
      String.raw`${AMOUNT}\shas\sbeen\ssuccessfully\sadded\sto\syour\saccount\sending\s(?<account>[X*x]*\d+)` +
        String.raw`\sfrom\s(?<narration>.+?)\son\s${DATE_MON}`,
      'i',
    ),
  },
  {
    direction: 'DEBIT',
    pattern: new RegExp(
      String.raw`${AMOUNT}\sis\sdebited\sfrom\syour\saccount\sending\s(?<account>[X*x]*\d+)` +
        String.raw`\sand\scredited\sto\s(?<narration>.+?)\son\s${DATE_MON}`,
      'i',
    ),
  },
  {
    direction: 'DEBIT',
    pattern: new RegExp(
      String.raw`Your\sA/c\s(?<account>[X*x]*\d+)\sis\sdebited\sfor\sINR\s(?<amount>\d[\d,]*(?:\.\d{1,2})?)` +
        String.raw`\son\s${DATE_NUM}\sand\sA/c\s(?<other>[X*x]*\d+)\sis\scredited\.\s\(IMPS\sRef\sNo\.\s(?<ref>\d{6,})\)`,
      'i',
    ),
  },
];

const UPI_NARRATION = /^UPI-(?<ref>\d{6,})-.*-(?<payee>[X*x]*\d+)$/i;

function counterparty(narration: string): { merchant: string; upiRef: string | null } {
  const upi = UPI_NARRATION.exec(narration)?.groups;
  const payee = sanitizeLast4(upi?.payee);
  if (upi?.ref && payee) {
    return { merchant: `account ending ${payee}`, upiRef: upi.ref };
  }
  const name = (narration.split('-').pop() ?? '').trim();
  // A masked account number as the payee: keep only its last 4 digits.
  const masked = /^[X*\d]+$/i.test(name);
  if (!masked) return { merchant: name, upiRef: null };
  const payeeLast4 = sanitizeLast4(name);
  return {
    merchant: payeeLast4 ? `account ending ${payeeLast4}` : 'unknown account',
    upiRef: null,
  };
}

export const hdfcAccountAlerts: Parser = {
  id: 'hdfc-account-alerts',
  parse(text): ParsedTransaction | null {
    for (const { direction, pattern } of TEMPLATES) {
      const groups = pattern.exec(text)?.groups;
      if (!groups) continue;

      const { amount, account, narration, dd, mon, mm, yy, yyyy, other, ref } = groups;
      if (!amount || !dd) continue;
      const last4 = sanitizeLast4(account);

      const txnDate =
        mon && yyyy ? parseDmyMonthName(dd, mon, yyyy) : mm && yy ? parseDmy(dd, mm, yy) : null;
      const normalizedAmount = normalizeAmount(amount);
      const party = narration
        ? counterparty(narration.trim())
        : { merchant: `account ending ${sanitizeLast4(other) ?? ''}`.trim(), upiRef: ref ?? null };
      if (!txnDate || !normalizedAmount || !party.merchant) continue;

      return {
        direction,
        amount: normalizedAmount,
        bank: 'hdfc',
        instrument: 'ACCOUNT',
        last4,
        vpa: last4 ? `account ending ${last4}` : 'bank account',
        merchant: party.merchant,
        merchantKey: toMerchantKey(party.merchant),
        txnDate,
        upiRef: party.upiRef,
      };
    }
    return null;
  },
};
