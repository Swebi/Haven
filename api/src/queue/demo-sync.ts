import { UnrecoverableError, type Job } from 'bullmq';
import { DEMO_ACCOUNTS } from '../data/demo-ledger.js';
import { addDays, todayIst } from '../lib/day.js';
import { parseMoney } from '../lib/money.js';
import { prisma } from '../lib/prisma.js';
import { toMerchantKey } from '../lib/text.js';
import type { SyncProgress, SyncResult, SyncUserData } from './sync-queue.js';

/**
 * A pretend inbox sync for the shared demo. It never talks to Gmail or any other
 * network: it pauses so the existing progress UI has something to show, then inserts
 * a small fictional batch (two of them untagged, and Swiggy / Uber matched to the
 * vendor rules already on the demo user).
 */
const BATCH = [
  {
    merchant: 'SWIGGY',
    vpa: 'swiggy.orders@hdfcbank',
    rupees: 286,
    account: 'salary' as const,
    dayOffset: 0,
    bare: false,
  },
  {
    merchant: 'UBER INDIA',
    vpa: 'uber.rides@axisbank',
    rupees: 164,
    account: 'salary' as const,
    dayOffset: -1,
    bare: false,
  },
  {
    merchant: 'Sri Muthukumaran Medical and General Stores and Diagnostics',
    vpa: 'muthukumaran.medicals@okicici',
    rupees: 128,
    account: 'debit' as const,
    dayOffset: 0,
    bare: true,
  },
  {
    merchant: 'CHAI POINT',
    vpa: 'chaipoint.indiranagar@ybl',
    rupees: 10,
    account: 'debit' as const,
    dayOffset: 0,
    bare: true,
  },
];

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function runDemoSync(job: Job<SyncUserData>): Promise<SyncResult> {
  const { userId } = job.data;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isDemo: true },
  });
  if (!user?.isDemo) throw new UnrecoverableError('Demo sync was queued for a real account.');

  const found = BATCH.length;
  await job.updateProgress({ phase: 'listing', found: 0, processed: 0 } satisfies SyncProgress);
  await pause(1400);
  await job.updateProgress({ phase: 'listing', found, processed: 0 } satisfies SyncProgress);
  await pause(1600);
  await job.updateProgress({ phase: 'reading', found, processed: 2 } satisfies SyncProgress);
  await pause(1400);

  const accounts = await prisma.account.findMany({
    where: { userId },
    select: { id: true, kind: true, last4: true },
  });
  const accountFor = (key: 'salary' | 'debit') => {
    const spec = DEMO_ACCOUNTS[key];
    const row = accounts.find((a) => a.kind === spec.kind && a.last4.trim() === spec.last4);
    if (!row) throw new UnrecoverableError('The demo accounts are missing.');
    return row;
  };

  const prior = await prisma.transaction.count({
    where: { userId, gmailMessageId: { startsWith: 'demo-live-' } },
  });
  const batch = Math.floor(prior / BATCH.length);
  const today = todayIst();

  const data = await Promise.all(
    BATCH.map(async (item, i) => {
      const source = accountFor(item.account);
      const card = item.account === 'debit';
      const merchantKey = toMerchantKey(item.merchant);
      const rule = item.bare
        ? null
        : await prisma.vendorRule.findUnique({
            where: { userId_merchantKey: { userId, merchantKey } },
            select: { categoryId: true },
          });
      const date = addDays(today, item.dayOffset);
      const whole = item.bare ? item.rupees : item.rupees + (batch % 6) * 13;
      const amount = item.merchant === 'UBER INDIA' ? `${String(whole)}.50` : `${String(whole)}.00`;
      return {
        userId,
        gmailMessageId: `demo-live-${String(batch)}-${String(i)}`,
        upiRef: card ? null : `93${String(800000 + batch * 10 + i).padStart(10, '0')}`,
        direction: 'DEBIT' as const,
        amount: parseMoney(amount),
        accountLast4: source.last4.trim(),
        accountId: source.id,
        vpa: card ? `card ending ${source.last4.trim()}` : item.vpa,
        merchant: item.merchant,
        merchantKey,
        txnDate: new Date(`${date}T00:00:00Z`),
        receivedAt: item.dayOffset === 0 ? new Date() : new Date(`${date}T21:10:00+05:30`),
        categoryId: rule?.categoryId ?? null,
        taggedBy: rule ? ('RULE' as const) : null,
      };
    }),
  );

  const stored = await prisma.transaction.createMany({ data, skipDuplicates: true });
  await job.updateProgress({ phase: 'reading', found, processed: found } satisfies SyncProgress);
  return { stored: stored.count, unparsed: 0, skipped: data.length - stored.count };
}
