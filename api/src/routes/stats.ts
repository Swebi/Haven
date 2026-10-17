import { Router } from 'express';
import { z } from 'zod';
import { moneyToString } from '../lib/money.js';
import { monthParam, monthRange } from '../lib/month.js';
import { prisma, Prisma } from '../lib/prisma.js';
import { currentUser } from '../middleware/auth.js';

export const statsRouter = Router();

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const SMALL_PAYMENT = new Prisma.Decimal(100);
/** A vendor needs this many payments before the sync screen teases about it. */
const MIN_REPEAT_COUNT = 3;

/** Vendor families the sync screen can tease about. A flag is true when any payment matches. */
const FLAG_PATTERNS: Record<string, RegExp> = {
  swiggy: /swiggy/,
  zomato: /zomato/,
  amazon: /amazon|amzn/,
  uber: /uber/,
  blinkit: /blinkit/,
  zepto: /zepto/,
  chai: /chai|coffee|tea\b|cafe|brew|tokai|starbucks|chaayos/,
};

/**
 * A few numbers about one month, for the jokes on the sync screen. Only computed values come
 * back: counts, one vendor name, one amount. Never rows.
 */
statsRouter.get('/quips', async (req, res) => {
  const { id: userId } = currentUser(req);
  const { month } = z.object({ month: monthParam }).parse(req.query);
  const rows = await prisma.transaction.findMany({
    where: { userId, direction: 'DEBIT', txnDate: monthRange(month) },
    select: { merchant: true, merchantKey: true, amount: true, txnDate: true },
  });

  const flags = Object.fromEntries(Object.keys(FLAG_PATTERNS).map((k) => [k, false]));
  const perVendor = new Map<string, { name: string; count: number }>();
  const perWeekday = new Array<number>(7).fill(0);
  let small = 0;
  let biggest: { amount: Prisma.Decimal; merchant: string } | null = null;

  for (const row of rows) {
    for (const [flag, pattern] of Object.entries(FLAG_PATTERNS)) {
      if (pattern.test(row.merchantKey)) flags[flag] = true;
    }
    const vendor = perVendor.get(row.merchantKey) ?? { name: row.merchant, count: 0 };
    vendor.count += 1;
    perVendor.set(row.merchantKey, vendor);
    perWeekday[row.txnDate.getUTCDay()] = (perWeekday[row.txnDate.getUTCDay()] ?? 0) + 1;
    if (row.amount.lessThan(SMALL_PAYMENT)) small += 1;
    if (!biggest || row.amount.greaterThan(biggest.amount)) {
      biggest = { amount: row.amount, merchant: row.merchant };
    }
  }

  const topVendor = [...perVendor.values()].sort((a, b) => b.count - a.count)[0];
  const busiestIndex = perWeekday.indexOf(Math.max(...perWeekday));

  res.json({
    month,
    payments: rows.length,
    flags,
    topVendor: topVendor && topVendor.count >= MIN_REPEAT_COUNT ? topVendor : null,
    smallPayments: small,
    biggest: biggest ? { amount: moneyToString(biggest.amount), merchant: biggest.merchant } : null,
    busiestWeekday: rows.length >= 7 ? (WEEKDAYS[busiestIndex] ?? null) : null,
  });
});
