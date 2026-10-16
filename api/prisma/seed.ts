import 'dotenv/config';
import bcrypt from 'bcrypt';
import { prisma } from '../src/lib/prisma.js';
import { parseMoney } from '../src/lib/money.js';
import { toMerchantKey } from '../src/lib/text.js';

const DEMO_EMAIL = 'demo@spend.local';
const DEMO_PASSWORD = 'demo1234';

interface SeedTxn {
  date: string; // YYYY-MM-DD
  merchant: string;
  vpa: string;
  amount: string;
  category?: string;
}

// Vendors that the demo user has "tagged once", so their repeats come in as RULE.
const rules: Record<string, string> = {
  'snack shack inc': 'Breakfast',
  'blue tokai coffee': 'Coffee',
  'uber india': 'Transport',
  bigbasket: 'Groceries',
};

const txns: SeedTxn[] = [
  { date: '2026-08-02', merchant: 'SNACK SHACK INC', vpa: 'snackshack@ybl', amount: '20.00' },
  { date: '2026-08-03', merchant: 'BLUE TOKAI COFFEE', vpa: 'bluetokai@okhdfc', amount: '310.00' },
  { date: '2026-08-07', merchant: 'UBER INDIA', vpa: 'uber.rides@axisbank', amount: '246.75' },
  { date: '2026-08-11', merchant: 'BIGBASKET', vpa: 'bigbasket@icici', amount: '1,842.00' },
  {
    date: '2026-08-15',
    merchant: 'AIRTEL PAYMENTS',
    vpa: 'airtel@paytm',
    amount: '599.00',
    category: 'Bills',
  },
  { date: '2026-08-19', merchant: 'SNACK SHACK INC', vpa: 'snackshack@ybl', amount: '45.00' },
  {
    date: '2026-08-24',
    merchant: 'PVR CINEMAS',
    vpa: 'pvr@hdfcbank',
    amount: '780.00',
    category: 'Fun',
  },
  {
    date: '2026-08-28',
    merchant: 'RAMESH KUMAR',
    vpa: 'ramesh.k@oksbi',
    amount: '1,200.00',
    category: 'Rent share',
  },
  { date: '2026-09-01', merchant: 'BLUE TOKAI COFFEE', vpa: 'bluetokai@okhdfc', amount: '290.00' },
  { date: '2026-09-04', merchant: 'UBER INDIA', vpa: 'uber.rides@axisbank', amount: '188.40' },
  { date: '2026-09-06', merchant: 'SNACK SHACK INC', vpa: 'snackshack@ybl', amount: '20.00' },
  { date: '2026-09-09', merchant: 'BIGBASKET', vpa: 'bigbasket@icici', amount: '2,315.60' },
  {
    date: '2026-09-12',
    merchant: 'ZOMATO',
    vpa: 'zomato@hdfcbank',
    amount: '432.00',
    category: 'Eating out',
  },
  {
    date: '2026-09-15',
    merchant: 'AIRTEL PAYMENTS',
    vpa: 'airtel@paytm',
    amount: '599.00',
    category: 'Bills',
  },
  {
    date: '2026-09-18',
    merchant: 'CULT FIT',
    vpa: 'cultfit@ybl',
    amount: '1,499.00',
    category: 'Health',
  },
  { date: '2026-09-22', merchant: 'SNACK SHACK INC', vpa: 'snackshack@ybl', amount: '35.00' },
  {
    date: '2026-09-27',
    merchant: 'ZOMATO',
    vpa: 'zomato@hdfcbank',
    amount: '518.00',
    category: 'Eating out',
  },
  { date: '2026-09-30', merchant: 'IRCTC', vpa: 'irctc@sbi', amount: '1,265.50' },
  { date: '2026-10-01', merchant: 'BLUE TOKAI COFFEE', vpa: 'bluetokai@okhdfc', amount: '340.00' },
  { date: '2026-10-02', merchant: 'SNACK SHACK INC', vpa: 'snackshack@ybl', amount: '20.00' },
  { date: '2026-10-03', merchant: 'UBER INDIA', vpa: 'uber.rides@axisbank', amount: '212.00' },
  { date: '2026-10-05', merchant: 'BIGBASKET', vpa: 'bigbasket@icici', amount: '1,104.25' },
  { date: '2026-10-07', merchant: 'CHAI POINT', vpa: 'chaipoint@ybl', amount: '60.00' },
  {
    date: '2026-10-08',
    merchant: 'ZOMATO',
    vpa: 'zomato@hdfcbank',
    amount: '389.00',
    category: 'Eating out',
  },
  { date: '2026-10-09', merchant: 'CHAI POINT', vpa: 'chaipoint@ybl', amount: '60.00' },
  { date: '2026-10-10', merchant: 'SHARMA MEDICALS', vpa: 'sharmamed@okaxis', amount: '276.00' },
  { date: '2026-10-11', merchant: 'UBER INDIA', vpa: 'uber.rides@axisbank', amount: '164.90' },
  { date: '2026-10-12', merchant: 'DECATHLON SPORTS', vpa: 'decathlon@icici', amount: '2,499.00' },
  {
    date: '2026-10-14',
    merchant: 'SNACK SHACK INC',
    vpa: '***************line@ybl',
    amount: '20.00',
  },
  { date: '2026-10-15', merchant: 'AMAZON PAY', vpa: 'amazon@apl', amount: '849.00' },
];

async function main(): Promise<void> {
  await prisma.user.deleteMany({ where: { email: DEMO_EMAIL } });

  const user = await prisma.user.create({
    data: { email: DEMO_EMAIL, passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12) },
  });

  await prisma.vendorRule.createMany({
    data: Object.entries(rules).map(([merchantKey, category]) => ({
      userId: user.id,
      merchantKey,
      category,
    })),
  });

  await prisma.transaction.createMany({
    data: txns.map((t, i) => {
      const merchantKey = toMerchantKey(t.merchant);
      const ruleCategory = rules[merchantKey];
      const seq = String(i + 1).padStart(4, '0');
      return {
        userId: user.id,
        gmailMessageId: `seed-${seq}`,
        upiRef: `9000000${seq}`,
        direction: 'DEBIT' as const,
        amount: parseMoney(t.amount),
        accountLast4: '1234',
        vpa: t.vpa,
        merchant: t.merchant,
        merchantKey,
        txnDate: new Date(`${t.date}T00:00:00Z`),
        receivedAt: new Date(`${t.date}T09:30:00+05:30`),
        category: t.category ?? ruleCategory ?? null,
        taggedBy: t.category ? ('USER' as const) : ruleCategory ? ('RULE' as const) : null,
      };
    }),
  });

  console.log(`Seeded ${DEMO_EMAIL} / ${DEMO_PASSWORD} with ${txns.length} transactions.`);
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
