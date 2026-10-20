import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import { buildDemoLedger, DEMO_ACCOUNTS, DEMO_BANK, DEMO_RULES } from '../data/demo-ledger.js';
import { todayIst } from '../lib/day.js';
import { parseMoney } from '../lib/money.js';
import { prisma } from '../lib/prisma.js';
import { toMerchantKey } from '../lib/text.js';
import { seedSystemCategories } from './seed-categories.js';
import { DEMO_EMAIL } from './demo-user.js';

export interface DemoSeedResult {
  /** True when the fictional ledger was written on this call. */
  created: boolean;
  payments: number;
}

let inflight: Promise<DemoSeedResult> | null = null;

/**
 * Create the shared demo user and ledger if they are not there yet.
 * `reset` wipes that user's payments and writes the fictional set again.
 * Other users are never touched.
 */
export function ensureDemoLedger(opts?: { reset?: boolean }): Promise<DemoSeedResult> {
  if (opts?.reset) return writeDemoLedger(true);
  inflight ??= writeDemoLedger(false).finally(() => {
    inflight = null;
  });
  return inflight;
}

async function writeDemoLedger(reset: boolean): Promise<DemoSeedResult> {
  await seedSystemCategories();
  const existing = await prisma.user.findUnique({
    where: { email: DEMO_EMAIL },
    select: { id: true, _count: { select: { transactions: true } } },
  });
  if (existing && existing._count.transactions > 0 && !reset) {
    return { created: false, payments: existing._count.transactions };
  }

  const userId = existing
    ? existing.id
    : (
        await prisma.user.create({
          data: {
            email: DEMO_EMAIL,
            // Nobody knows this. Password login is refused for isDemo either way.
            passwordHash: await bcrypt.hash(randomBytes(32).toString('hex'), 12),
            isDemo: true,
          },
          select: { id: true },
        })
      ).id;

  if (existing) {
    await prisma.user.update({ where: { id: userId }, data: { isDemo: true } });
    await prisma.transaction.deleteMany({ where: { userId } });
    await prisma.vendorRule.deleteMany({ where: { userId } });
    await prisma.aiVendorGuess.deleteMany({ where: { userId } });
    await prisma.unparsedEmail.deleteMany({ where: { userId } });
    await prisma.account.deleteMany({ where: { userId } });
    await prisma.category.deleteMany({ where: { userId } });
  }

  const cats = await prisma.category.findMany({
    where: { userId: null, archivedAt: null },
    select: { id: true, slug: true },
  });
  const idBySlug = new Map(cats.map((c) => [c.slug, c.id]));
  const catId = (slug: string): string => {
    const id = idBySlug.get(slug);
    if (!id) throw new Error(`Demo ledger refers to unknown category ${slug}`);
    return id;
  };

  await prisma.vendorRule.createMany({
    data: DEMO_RULES.map((rule) => ({
      userId,
      merchantKey: toMerchantKey(rule.merchant),
      categoryId: catId(rule.slug),
    })),
  });

  const accounts = new Map<string, { id: string; last4: string }>();
  for (const [key, spec] of Object.entries(DEMO_ACCOUNTS)) {
    const row = await prisma.account.create({
      data: {
        userId,
        bank: DEMO_BANK,
        kind: spec.kind,
        last4: spec.last4,
        nickname: spec.nickname,
      },
      select: { id: true, last4: true },
    });
    accounts.set(key, row);
  }

  const drafts = buildDemoLedger(todayIst());
  const data = drafts.map((draft, i) => {
    const source = accounts.get(draft.account);
    if (!source) throw new Error(`Demo ledger refers to unknown account ${draft.account}`);
    const card = draft.account === 'credit' || draft.account === 'debit';
    const seq = String(i + 1).padStart(6, '0');
    const hour = 8 + ((i * 3) % 14);
    const minute = (i * 17) % 60;
    return {
      userId,
      gmailMessageId: `demo-${seq}`,
      upiRef: card ? null : `81${seq}0000`.slice(0, 12),
      direction: draft.direction,
      amount: parseMoney(draft.amount),
      accountLast4: source.last4,
      accountId: source.id,
      vpa: card ? `card ending ${source.last4}` : draft.vpa,
      merchant: draft.merchant,
      merchantKey: toMerchantKey(draft.merchant),
      txnDate: new Date(`${draft.date}T00:00:00Z`),
      receivedAt: new Date(
        `${draft.date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`,
      ),
      categoryId: draft.slug ? catId(draft.slug) : null,
      taggedBy: draft.taggedBy,
    };
  });

  for (let i = 0; i < data.length; i += 200) {
    await prisma.transaction.createMany({ data: data.slice(i, i + 200) });
  }

  return { created: true, payments: data.length };
}
