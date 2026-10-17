import { toMerchantKey } from '../lib/text.js';
import { normalizeAmount, parseDmy, parseDmyMonthName } from './dates.js';
import { sanitizeLast4 } from './sanitize.js';
import type { ParsedTransaction, Parser } from './types.js';

/*
 * HDFC Bank debit card alerts. Three templates:
 *   purchase "using" - Thank you for using [your] HDFC Bank Debit Card ending [with] 5791
 *     for Rs[.] 2399.00 at ANTHROPIC* CLAUDE SUB on 19-08-2026 22:57:21.
 *   purchase "debited" - Rs.283.00 is debited from your HDFC Bank Debit Card ending 5791
 *     at SWIGGY E COM on 22 Sep, 2026 at 10:07:29.
 *   ATM - Debit Card ending 5791 for ATM withdrawal for Rs 10000.00 in CHENGALPATTU
 *     at GROUND FLOOR NO 69 on 04-10-2026 18:32:03.
 * None carries a UPI reference, so upiRef is null and the card stands in for the VPA. The ATM
 * alert has no payee, so its merchant is the constant "ATM withdrawal" (one vendor rule covers it).
 * Input is already whitespace-collapsed.
 */
const AMOUNT = String.raw`Rs\.?\s?(?<amount>\d[\d,]*(?:\.\d{1,2})?)`;
const CARD = String.raw`Debit\sCard\sending\s(?:with\s)?(?<card>[X*x]*\d+)`;
const DMY_DASHED = String.raw`(?<dd>\d{2})-(?<mm>\d{2})-(?<yyyy>\d{4})`;

const PURCHASE_USING = new RegExp(
  `${CARD}\\sfor\\s${AMOUNT}\\sat\\s(?<merchant>.+?)\\son\\s${DMY_DASHED}`,
  'i',
);
const PURCHASE_DEBITED = new RegExp(
  `${AMOUNT}\\sis\\sdebited\\sfrom\\syour\\sHDFC\\sBank\\s${CARD}\\sat\\s(?<merchant>.+?)` +
    String.raw`\son\s(?<dd>\d{1,2})\s(?<mon>[A-Za-z]{3,9}),?\s(?<yyyy>\d{4})`,
  'i',
);
const ATM = new RegExp(
  `${CARD}\\sfor\\sATM\\swithdrawal\\sfor\\s${AMOUNT}\\sin\\s.+?\\son\\s${DMY_DASHED}`,
  'i',
);

function dateOf(g: Record<string, string | undefined>): string | null {
  const { dd, mm, mon, yyyy } = g;
  if (!dd || !yyyy) return null;
  if (mm) return parseDmy(dd, mm, yyyy);
  return mon ? parseDmyMonthName(dd, mon, yyyy) : null;
}

export const hdfcDebitCard: Parser = {
  id: 'hdfc-debit-card',
  parse(text): ParsedTransaction | null {
    const atm = ATM.exec(text)?.groups;
    const groups = atm ?? PURCHASE_USING.exec(text)?.groups ?? PURCHASE_DEBITED.exec(text)?.groups;
    if (!groups) return null;

    const { amount, card } = groups;
    if (!amount) return null;
    const last4 = sanitizeLast4(card);

    const merchant = atm ? 'ATM withdrawal' : (groups.merchant ?? '').trim();
    const txnDate = dateOf(groups);
    const normalizedAmount = normalizeAmount(amount);
    if (!txnDate || !normalizedAmount || !merchant) return null;

    return {
      direction: 'DEBIT',
      amount: normalizedAmount,
      bank: 'hdfc',
      instrument: 'DEBIT_CARD',
      last4,
      vpa: last4 ? `card ending ${last4}` : 'debit card',
      merchant,
      merchantKey: toMerchantKey(merchant),
      txnDate,
      upiRef: null,
    };
  },
};
