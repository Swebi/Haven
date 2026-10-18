/**
 * Load-test data for profiling: one throwaway user with thousands of payments across 13 months
 * and several accounts and cards, shaped like real HDFC data (mostly debits, about half
 * untagged, a long tail of vendors). OFF BY DEFAULT: it only runs with HAVEN_LOAD_SEED=1, and
 * it only ever deletes and recreates its own user.
 *
 *   HAVEN_LOAD_SEED=1 npm run seed:load              # 12,000 payments
 *   HAVEN_LOAD_SEED=1 LOAD_SEED_COUNT=20000 npm run seed:load
 *   HAVEN_LOAD_SEED=1 LOAD_SEED_TODAY=2026-10-18 npm run seed:load   # same data on any day
 *
 * Point DATABASE_URL at a scratch database, never at real data.
 */
import bcrypt from 'bcrypt';
import { prisma } from '../src/lib/prisma.js';
import { addDays, todayIst } from '../src/lib/day.js';
import { toMerchantKey } from '../src/lib/text.js';
import { seedSystemCategories } from '../src/services/seed-categories.js';
import { Prisma } from '../src/generated/prisma/client.js';

const LOAD_EMAIL = 'load@spend.local';
const LOAD_PASSWORD = 'load12345';
const DAYS = 395;

if (process.env.HAVEN_LOAD_SEED !== '1') {
  console.error(
    'seed-load is off by default. Set HAVEN_LOAD_SEED=1 to run it on a scratch database.',
  );
  process.exit(1);
}
const COUNT = Number(process.env.LOAD_SEED_COUNT ?? 12000);

/** mulberry32: the same data every run. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(42);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)] as T;

const SYLLABLES = ['ka', 'ra', 'mi', 'tor', 'ven', 'lo', 'shi', 'pa', 'den', 'mar', 'zo', 'ul'];
const SUFFIXES = [
  'STORES',
  'CAFE',
  'MART',
  'TRADERS',
  'FOODS',
  'ENTERPRISES',
  'PVT LTD',
  'KITCHEN',
];
const BRANDS = ['SWIGGY', 'ZOMATO', 'AMAZON PAY', 'UBER INDIA', 'BLINKIT', 'ZEPTO', 'BLUE TOKAI'];

function vendorName(i: number): string {
  if (i < BRANDS.length) return BRANDS[i] as string;
  const n = 2 + Math.floor(rand() * 2);
  let word = '';
  for (let k = 0; k < n; k += 1) word += pick(SYLLABLES);
  return `${word.toUpperCase()} ${pick(SUFFIXES)}`;
}

/** Amount in paise, log-normal-ish: median about 90, a long tail into lakhs. */
function amount(): Prisma.Decimal {
  const rupees = Math.exp(4.5 + rand() * 2.2 + (rand() < 0.03 ? rand() * 4 : 0));
  return new Prisma.Decimal(Math.max(1, Math.round(rupees * 100)) / 100);
}

async function main(): Promise<void> {
  await seedSystemCategories();
  const subs = await prisma.category.findMany({
    where: { userId: null, parentId: { not: null }, archivedAt: null },
    select: { id: true, directions: true },
  });
  const debitCats = subs.filter((c) => c.directions !== 'CREDIT').map((c) => c.id);
  const creditCats = subs.filter((c) => c.directions !== 'DEBIT').map((c) => c.id);

  await prisma.user.deleteMany({ where: { email: LOAD_EMAIL } });
  const user = await prisma.user.create({
    data: { email: LOAD_EMAIL, passwordHash: await bcrypt.hash(LOAD_PASSWORD, 12) },
  });

  const accountSpecs = [
    { kind: 'ACCOUNT', last4: '1234', weight: 0.62 },
    { kind: 'ACCOUNT', last4: '2468', weight: 0.2 },
    { kind: 'ACCOUNT', last4: '1357', weight: 0.04 },
    { kind: 'CREDIT_CARD', last4: '3579', weight: 0.08 },
    { kind: 'CREDIT_CARD', last4: '4680', weight: 0.03 },
    { kind: 'DEBIT_CARD', last4: '5791', weight: 0.03 },
  ] as const;
  // Fixed ids: card line art is seeded from the account id, so screenshots stay comparable.
  await prisma.account.deleteMany({ where: { id: { startsWith: 'load-account-' } } });
  const accounts = await Promise.all(
    accountSpecs.map((s, i) =>
      prisma.account.create({
        data: {
          id: `load-account-${i + 1}`,
          userId: user.id,
          bank: 'hdfc',
          kind: s.kind,
          last4: s.last4,
        },
      }),
    ),
  );
  const pickAccount = () => {
    let r = rand();
    for (let i = 0; i < accountSpecs.length; i += 1) {
      r -= accountSpecs[i]?.weight ?? 0;
      if (r <= 0) return accounts[i] ?? accounts[0];
    }
    return accounts[0];
  };

  // About 1,200 vendors with a Zipf-like popularity, each with a stable category.
  const vendors = Array.from({ length: 1200 }, (_, i) => {
    const merchant = vendorName(i);
    return {
      merchant,
      merchantKey: toMerchantKey(merchant),
      vpa: `${merchant
        .toLowerCase()
        .replace(/[^a-z]/g, '')
        .slice(0, 12)}${i}@okhdfc`,
      debitCat: pick(debitCats),
      creditCat: pick(creditCats),
    };
  });
  const zipf = () =>
    vendors[Math.min(vendors.length - 1, Math.floor(Math.pow(rand(), 2.2) * vendors.length))];

  // A vendor rule for the most popular fifth, like a user who tagged their regulars.
  const ruled = new Set(vendors.slice(0, 240).map((v) => v.merchantKey));
  await prisma.vendorRule.createMany({
    data: vendors
      .filter((v) => ruled.has(v.merchantKey))
      // Distinct times, so "recent" categories (rules by updatedAt) come out the same every run.
      .map((v, i) => ({
        userId: user.id,
        merchantKey: v.merchantKey,
        categoryId: v.debitCat,
        updatedAt: new Date(Date.UTC(2026, 0, 1) + i * 1000),
      })),
    skipDuplicates: true,
  });

  // LOAD_SEED_TODAY=YYYY-MM-DD pins the data to a day, so runs on different days compare.
  const today = process.env.LOAD_SEED_TODAY ?? todayIst();
  const start = addDays(today, -DAYS);
  const rows: Prisma.TransactionCreateManyInput[] = [];
  for (let i = 0; i < COUNT; i += 1) {
    const v = zipf() ?? vendors[0];
    if (!v) throw new Error('no vendors');
    const credit = rand() < 0.1;
    const day = addDays(start, Math.floor(rand() * (DAYS + 1)));
    const account = pickAccount();
    if (!account) throw new Error('no accounts');
    const r = rand();
    // About 55% untagged; of the rest most are AI or RULE, a few by hand.
    const taggedBy = r < 0.55 ? null : r < 0.8 ? 'AI' : r < 0.97 ? 'RULE' : 'USER';
    const seq = String(i).padStart(6, '0');
    rows.push({
      userId: user.id,
      gmailMessageId: `load-${seq}`,
      upiRef:
        account.kind === 'ACCOUNT'
          ? `8${seq}${String(Math.floor(rand() * 1e5)).padStart(5, '0')}`
          : null,
      direction: credit ? 'CREDIT' : 'DEBIT',
      amount: amount(),
      accountLast4: account.last4,
      accountId: account.id,
      vpa: account.kind === 'ACCOUNT' ? v.vpa : `card ending ${account.last4}`,
      merchant: v.merchant,
      merchantKey: v.merchantKey,
      txnDate: new Date(`${day}T00:00:00Z`),
      receivedAt: new Date(
        new Date(`${day}T00:00:00+05:30`).getTime() + Math.floor(rand() * 86_400_000),
      ),
      categoryId: taggedBy ? (credit ? v.creditCat : v.debitCat) : null,
      taggedBy,
    });
  }
  for (let i = 0; i < rows.length; i += 2000) {
    await prisma.transaction.createMany({ data: rows.slice(i, i + 2000), skipDuplicates: true });
  }
  await prisma.$executeRawUnsafe('ANALYZE "Transaction"');
  const n = await prisma.transaction.count({ where: { userId: user.id } });
  console.log(
    `Seeded ${LOAD_EMAIL} with ${n} payments over ${DAYS + 1} days, ${accounts.length} accounts.`,
  );
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
