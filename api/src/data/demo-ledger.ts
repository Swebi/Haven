/**
 * The shared demo ledger. Every person, amount, VPA and reference is fictional.
 * Merchant names include real brands (Swiggy, HDFC and the rest) on purpose: they are
 * labels on made-up payments, not copies of anyone's statements. Nothing here is read
 * from the database.
 *
 * About twelve months, roughly 70–110 payments each, ending on `today` (IST). One month
 * two steps back is a trip, so its net is negative. The current month keeps its bills
 * tagged and leaves most new day-to-day payments untagged.
 */
import { addDays, endOfMonthDay, shiftMonth } from '../lib/calendar.js';

export const DEMO_BANK = 'hdfc';

export const DEMO_ACCOUNTS = {
  salary: { kind: 'ACCOUNT' as const, last4: '4418', nickname: 'Salary' },
  savings: { kind: 'ACCOUNT' as const, last4: '9082', nickname: 'Savings' },
  debit: { kind: 'DEBIT_CARD' as const, last4: '6730', nickname: null },
  credit: { kind: 'CREDIT_CARD' as const, last4: '2291', nickname: null },
};

export type DemoAccountKey = keyof typeof DEMO_ACCOUNTS;
export type DemoTaggedBy = 'USER' | 'RULE' | 'AI';

export interface DemoDraft {
  date: string;
  merchant: string;
  vpa: string;
  amount: string;
  direction: 'DEBIT' | 'CREDIT';
  account: DemoAccountKey;
  slug: string | null;
  taggedBy: DemoTaggedBy | null;
}

/**
 * What a pretend inbox sync adds to the demo ledger (see `queue/demo-sync.ts` and the browser's
 * own demo, `client/src/demo`): two payments that match a vendor rule and two that do not.
 * `bare` ones are never matched to a rule.
 */
export interface DemoSyncItem {
  merchant: string;
  vpa: string;
  rupees: number;
  account: DemoAccountKey;
  dayOffset: number;
  bare: boolean;
}

export const DEMO_SYNC_BATCH: readonly DemoSyncItem[] = [
  {
    merchant: 'SWIGGY',
    vpa: 'swiggy.orders@hdfcbank',
    rupees: 286,
    account: 'salary',
    dayOffset: 0,
    bare: false,
  },
  {
    merchant: 'UBER INDIA',
    vpa: 'uber.rides@axisbank',
    rupees: 164,
    account: 'salary',
    dayOffset: -1,
    bare: false,
  },
  {
    merchant: 'Sri Muthukumaran Medical and General Stores and Diagnostics',
    vpa: 'muthukumaran.medicals@okicici',
    rupees: 128,
    account: 'debit',
    dayOffset: 0,
    bare: true,
  },
  {
    merchant: 'CHAI POINT',
    vpa: 'chaipoint.indiranagar@ybl',
    rupees: 10,
    account: 'debit',
    dayOffset: 0,
    bare: true,
  },
];

/** Merchants whose repeats are a vendor rule. Keys are toMerchantKey(merchant). */
export const DEMO_RULES: readonly { merchant: string; slug: string }[] = [
  { merchant: 'SWIGGY', slug: 'food-drinks/delivery' },
  { merchant: 'ZOMATO', slug: 'food-drinks/delivery' },
  { merchant: 'UBER INDIA', slug: 'transport/uber' },
  { merchant: 'ZEPTO', slug: 'groceries/quick-commerce' },
  { merchant: 'BLINKIT', slug: 'groceries/quick-commerce' },
  { merchant: 'AMAZON PAY', slug: 'shopping/electronics' },
  { merchant: 'FLIPKART', slug: 'shopping/clothes' },
  { merchant: 'SPOTIFY', slug: 'subscription/music' },
  { merchant: 'NETFLIX', slug: 'subscription/netflix' },
  { merchant: 'GOOGLE ONE', slug: 'subscription/cloud-storage' },
  { merchant: 'AIRTEL', slug: 'bill/phone' },
  { merchant: 'ACT Fibernet', slug: 'bill/internet-wi-fi' },
  { merchant: 'Bescom', slug: 'bill/electricity' },
  { merchant: 'CULT FIT', slug: 'fitness/gym' },
  { merchant: 'GROWW', slug: 'investment/mutual-funds' },
  { merchant: 'Bangalore Metro', slug: 'transport/metro' },
  { merchant: 'BLUE TOKAI COFFEE', slug: 'food-drinks/tea-coffee' },
  { merchant: 'ATM withdrawal', slug: 'cash-withdrawal' },
  { merchant: 'IndiGo', slug: 'travel/flights' },
  { merchant: 'HP Petrol', slug: 'transport/fuel' },
];

const LONG_MERCHANT = 'Sri Muthukumaran Medical and General Stores and Diagnostics';

interface Spot {
  merchant: string;
  vpa: string;
  slug: string | null;
  via: DemoTaggedBy | null;
  account: DemoAccountKey;
  lo: number;
  hi: number;
  paise?: boolean;
}

const OFTEN: Spot[] = [
  {
    merchant: 'SWIGGY',
    vpa: 'swiggy.orders@hdfcbank',
    slug: 'food-drinks/delivery',
    via: 'RULE',
    account: 'salary',
    lo: 180,
    hi: 640,
  },
  {
    merchant: 'ZOMATO',
    vpa: 'zomato.order@hdfcbank',
    slug: 'food-drinks/delivery',
    via: 'RULE',
    account: 'salary',
    lo: 160,
    hi: 580,
  },
  {
    merchant: 'ZEPTO',
    vpa: 'zepto.now@yesbank',
    slug: 'groceries/quick-commerce',
    via: 'RULE',
    account: 'salary',
    lo: 240,
    hi: 920,
  },
  {
    merchant: 'UBER INDIA',
    vpa: 'uber.rides@axisbank',
    slug: 'transport/uber',
    via: 'RULE',
    account: 'salary',
    lo: 84,
    hi: 360,
    paise: true,
  },
  {
    merchant: 'Bangalore Metro',
    vpa: 'bmrcl.metro@sbi',
    slug: 'transport/metro',
    via: 'RULE',
    account: 'salary',
    lo: 20,
    hi: 55,
  },
  {
    merchant: 'CHAI POINT',
    vpa: 'chaipoint.indiranagar@ybl',
    slug: 'food-drinks/tea-coffee',
    via: 'USER',
    account: 'debit',
    lo: 20,
    hi: 80,
  },
];

const SOMETIMES: Spot[] = [
  {
    merchant: 'BLINKIT',
    vpa: 'blinkit.order@paytm',
    slug: 'groceries/quick-commerce',
    via: 'RULE',
    account: 'salary',
    lo: 190,
    hi: 740,
  },
  {
    merchant: 'AMAZON PAY',
    vpa: 'amazonpay@apl',
    slug: 'shopping/electronics',
    via: 'RULE',
    account: 'credit',
    lo: 399,
    hi: 1899,
  },
  {
    merchant: 'FLIPKART',
    vpa: 'flipkart.pay@axisbank',
    slug: 'shopping/clothes',
    via: 'RULE',
    account: 'credit',
    lo: 449,
    hi: 1699,
  },
  {
    merchant: 'BLUE TOKAI COFFEE',
    vpa: 'bluetokai.koramangala@okhdfc',
    slug: 'food-drinks/tea-coffee',
    via: 'RULE',
    account: 'debit',
    lo: 180,
    hi: 420,
  },
  {
    merchant: 'AUTO RICKSHAW',
    vpa: 'namma.auto@ybl',
    slug: 'transport/auto',
    via: 'USER',
    account: 'salary',
    lo: 40,
    hi: 180,
  },
  {
    merchant: 'RAPIDO',
    vpa: 'rapido.bike@okaxis',
    slug: 'transport/rapido',
    via: 'USER',
    account: 'salary',
    lo: 35,
    hi: 140,
  },
  {
    merchant: "Domino's",
    vpa: 'dominos.pizza@hdfcbank',
    slug: 'food-drinks/fast-food',
    via: 'USER',
    account: 'salary',
    lo: 220,
    hi: 690,
  },
  {
    merchant: 'DMart',
    vpa: 'dmart.stores@icici',
    slug: 'groceries/staples',
    via: 'USER',
    account: 'debit',
    lo: 640,
    hi: 2100,
  },
  {
    merchant: 'Truffles',
    vpa: 'truffles.kitchen@okhdfc',
    slug: 'food-drinks/eating-out',
    via: 'USER',
    account: 'credit',
    lo: 480,
    hi: 1450,
  },
];

const RARE: Spot[] = [
  {
    merchant: 'DECATHLON',
    vpa: 'decathlon.sports@icici',
    slug: 'fitness/sports-gear',
    via: 'USER',
    account: 'credit',
    lo: 899,
    hi: 2499,
  },
  {
    merchant: 'PVR Cinemas',
    vpa: 'pvr.inox@hdfcbank',
    slug: 'entertainment/movies',
    via: 'USER',
    account: 'credit',
    lo: 320,
    hi: 860,
  },
  {
    merchant: 'APOLLO PHARMACY',
    vpa: 'apollo.pharmacy@okaxis',
    slug: 'medical/medicines',
    via: 'USER',
    account: 'debit',
    lo: 86,
    hi: 640,
  },
  {
    merchant: 'ATM withdrawal',
    vpa: 'atm@hdfcbank',
    slug: 'cash-withdrawal',
    via: 'RULE',
    account: 'debit',
    lo: 2000,
    hi: 5000,
  },
  {
    merchant: 'HP Petrol',
    vpa: 'hpcl.pump@okicici',
    slug: 'transport/fuel',
    via: 'RULE',
    account: 'debit',
    lo: 500,
    hi: 2000,
  },
  {
    merchant: 'IRCTC',
    vpa: 'irctc.eticket@sbi',
    slug: 'travel/intercity-travel',
    via: 'USER',
    account: 'credit',
    lo: 640,
    hi: 2100,
    paise: true,
  },
  {
    merchant: 'BookMyShow',
    vpa: 'bookmyshow.tix@hdfcbank',
    slug: 'entertainment/movies',
    via: 'AI',
    account: 'credit',
    lo: 280,
    hi: 920,
  },
  {
    merchant: 'KFC',
    vpa: 'kfc.india@yesbank',
    slug: 'food-drinks/fast-food',
    via: 'USER',
    account: 'salary',
    lo: 220,
    hi: 540,
  },
  {
    merchant: LONG_MERCHANT,
    vpa: 'muthukumaran.medicals@okicici',
    slug: null,
    via: null,
    account: 'debit',
    lo: 40,
    hi: 260,
  },
  {
    merchant: 'GIVEINDIA',
    vpa: 'giveindia.ngo@icici',
    slug: 'donation',
    via: 'USER',
    account: 'salary',
    lo: 200,
    hi: 1000,
  },
];

interface Built extends DemoDraft {
  keep: boolean;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function monthSeed(month: string): number {
  let h = 2166136261;
  for (const c of `haven-demo-${month}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function pick<T>(rng: () => number, list: readonly T[]): T {
  const item = list[Math.floor(rng() * list.length)];
  if (item === undefined) throw new Error('demo ledger picked from an empty list');
  return item;
}

function rupees(rng: () => number, lo: number, hi: number, paise = false): string {
  const whole = lo + Math.floor(rng() * (hi - lo + 1));
  const frac = paise ? Math.floor(rng() * 100) : 0;
  return `${String(whole)}.${String(frac).padStart(2, '0')}`;
}

function daysIn(month: string, today: string): string[] {
  const last = month === today.slice(0, 7) ? today : endOfMonthDay(`${month}-01`);
  const out: string[] = [];
  for (let d = `${month}-01`; d <= last; d = addDays(d, 1)) out.push(d);
  return out;
}

function weekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

function hasDay(days: readonly string[], dayOfMonth: number): string | null {
  const hit = days.find((d) => Number(d.slice(8)) === dayOfMonth);
  return hit ?? null;
}

function isMovement(slug: string | null): boolean {
  if (!slug) return false;
  return (
    slug === 'savings' ||
    slug === 'self-transfer' ||
    slug === 'lent' ||
    slug === 'return' ||
    slug === 'investment' ||
    slug.startsWith('investment/')
  );
}

function toPaise(amount: string): number {
  const [whole, frac = '0'] = amount.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0').slice(0, 2));
}

function pickSpot(rng: () => number): Spot {
  const roll = rng();
  const pool = roll < 0.64 ? OFTEN : roll < 0.9 ? SOMETIMES : RARE;
  return pick(rng, pool);
}

/**
 * Payments for one shared demo, from eleven months ago through `today`.
 * Throws if a full month falls outside 70–110 payments or the trip month is not in the red.
 */
export function buildDemoLedger(today: string): DemoDraft[] {
  const endMonth = today.slice(0, 7);
  const travelMonth = shiftMonth(endMonth, -2);
  const recentStart = addDays(today, -18);
  const all: DemoDraft[] = [];

  for (let month = shiftMonth(endMonth, -11); month <= endMonth; month = shiftMonth(month, 1)) {
    const rng = mulberry32(monthSeed(month));
    const days = daysIn(month, today);
    const rows: Built[] = [];

    const add = (
      date: string,
      spot: {
        merchant: string;
        vpa: string;
        amount: string;
        direction?: 'DEBIT' | 'CREDIT';
        account: DemoAccountKey;
        slug: string | null;
        via: DemoTaggedBy | null;
        sticky?: boolean;
      },
      keep: boolean,
    ) => {
      const recent = date >= recentStart;
      const wipe = recent && !spot.sticky && spot.via !== 'RULE' && spot.via !== 'AI';
      rows.push({
        date,
        merchant: spot.merchant,
        vpa: spot.vpa,
        amount: spot.amount,
        direction: spot.direction ?? 'DEBIT',
        account: spot.account,
        slug: wipe ? null : spot.slug,
        taggedBy: wipe ? null : spot.via,
        keep,
      });
    };

    const on = (dayOfMonth: number, fill: (date: string) => void) => {
      const date = hasDay(days, dayOfMonth);
      if (date) fill(date);
    };

    on(1, (date) => {
      add(
        date,
        {
          merchant: 'NORTHWIND LABS',
          vpa: 'northwind.payroll@hdfcbank',
          amount: '92000.00',
          direction: 'CREDIT',
          account: 'salary',
          slug: 'income/stipend-salary',
          via: 'USER',
          sticky: true,
        },
        true,
      );
    });
    on(3, (date) => {
      add(
        date,
        {
          merchant: 'Kavita Shah',
          vpa: 'kavita.shah@oksbi',
          amount: '22000.00',
          account: 'salary',
          slug: 'bill/rent',
          via: 'USER',
          sticky: true,
        },
        true,
      );
    });
    on(4, (date) => {
      add(
        date,
        {
          merchant: 'Bescom',
          vpa: 'bescom.bill@okicici',
          amount: rupees(rng, 1450, 2680),
          account: 'salary',
          slug: 'bill/electricity',
          via: 'RULE',
          sticky: true,
        },
        true,
      );
    });
    on(5, (date) => {
      add(
        date,
        {
          merchant: 'ACT Fibernet',
          vpa: 'act.fibernet@okhdfc',
          amount: '999.00',
          account: 'salary',
          slug: 'bill/internet-wi-fi',
          via: 'RULE',
          sticky: true,
        },
        true,
      );
    });
    on(6, (date) => {
      add(
        date,
        {
          merchant: 'AIRTEL',
          vpa: 'airtel.recharge@paytm',
          amount: '399.00',
          account: 'salary',
          slug: 'bill/phone',
          via: 'RULE',
          sticky: true,
        },
        true,
      );
    });
    on(7, (date) => {
      add(
        date,
        {
          merchant: 'SPOTIFY',
          vpa: 'spotify.india@hdfcbank',
          amount: '119.00',
          account: 'credit',
          slug: 'subscription/music',
          via: 'RULE',
          sticky: true,
        },
        true,
      );
    });
    on(8, (date) => {
      add(
        date,
        {
          merchant: 'NETFLIX',
          vpa: 'netflix.billing@hdfcbank',
          amount: '649.00',
          account: 'credit',
          slug: 'subscription/netflix',
          via: 'RULE',
          sticky: true,
        },
        true,
      );
    });
    on(9, (date) => {
      add(
        date,
        {
          merchant: 'GOOGLE ONE',
          vpa: 'google.one@okhdfc',
          amount: '130.00',
          account: 'salary',
          slug: 'subscription/cloud-storage',
          via: 'RULE',
          sticky: true,
        },
        true,
      );
    });
    on(10, (date) => {
      add(
        date,
        {
          merchant: 'CULT FIT',
          vpa: 'cultfit.membership@ybl',
          amount: '1499.00',
          account: 'salary',
          slug: 'fitness/gym',
          via: 'RULE',
          sticky: true,
        },
        true,
      );
    });
    on(11, (date) => {
      add(
        date,
        {
          merchant: 'GROWW',
          vpa: 'groww.sip@yesbank',
          amount: '5000.00',
          account: 'salary',
          slug: 'investment/mutual-funds',
          via: 'RULE',
          sticky: true,
        },
        true,
      );
    });
    on(12, (date) => {
      add(
        date,
        {
          merchant: 'Savings',
          vpa: 'self.transfer@hdfcbank',
          amount: '4000.00',
          account: 'salary',
          slug: 'savings',
          via: 'USER',
          sticky: true,
        },
        true,
      );
      add(
        date,
        {
          merchant: 'Self transfer',
          vpa: 'self.transfer@hdfcbank',
          amount: '4000.00',
          direction: 'CREDIT',
          account: 'savings',
          slug: 'self-transfer',
          via: 'USER',
          sticky: true,
        },
        true,
      );
    });
    on(15, (date) => {
      add(
        date,
        {
          merchant: 'HDFC Bank',
          vpa: 'interest.credit@hdfcbank',
          amount: rupees(rng, 180, 460),
          direction: 'CREDIT',
          account: 'savings',
          slug: 'income/interest',
          via: 'USER',
          sticky: true,
        },
        true,
      );
    });
    on(14, (date) => {
      add(
        date,
        {
          merchant: 'BookMyShow',
          vpa: 'bookmyshow.tix@hdfcbank',
          amount: rupees(rng, 280, 760),
          account: 'credit',
          slug: 'entertainment/movies',
          via: 'AI',
          sticky: true,
        },
        true,
      );
    });

    const monthNumber = Number(month.slice(5));
    if (monthNumber % 2 === 0) {
      on(16, (date) => {
        add(
          date,
          {
            merchant: 'AMAZON PAY',
            vpa: 'amazonpay.refund@apl',
            amount: rupees(rng, 249, 899),
            direction: 'CREDIT',
            account: 'credit',
            slug: 'income/refund',
            via: 'USER',
            sticky: true,
          },
          true,
        );
      });
    }
    if (monthNumber % 3 === 0) {
      on(18, (date) => {
        add(
          date,
          {
            merchant: 'Ananya Iyer',
            vpa: 'ananya.iyer@oksbi',
            amount: rupees(rng, 1500, 4000),
            direction: 'CREDIT',
            account: 'salary',
            slug: 'income/gift-received',
            via: 'USER',
            sticky: true,
          },
          true,
        );
      });
    }

    if (month === travelMonth) {
      const trip: {
        day: number;
        merchant: string;
        vpa: string;
        amount: string;
        account: DemoAccountKey;
        slug: string;
        via: DemoTaggedBy;
      }[] = [
        {
          day: 13,
          merchant: 'IndiGo',
          vpa: 'indigo.flights@hdfcbank',
          amount: '18450.00',
          account: 'credit',
          slug: 'travel/flights',
          via: 'RULE',
        },
        {
          day: 13,
          merchant: 'IndiGo',
          vpa: 'indigo.flights@hdfcbank',
          amount: '16990.00',
          account: 'credit',
          slug: 'travel/flights',
          via: 'RULE',
        },
        {
          day: 13,
          merchant: 'MakeMyTrip',
          vpa: 'makemytrip.stay@hdfcbank',
          amount: '26840.00',
          account: 'credit',
          slug: 'travel/hotel',
          via: 'USER',
        },
        {
          day: 15,
          merchant: 'Goa Dive Co',
          vpa: 'goa.dive@ybl',
          amount: '7200.00',
          account: 'credit',
          slug: 'travel/activities',
          via: 'USER',
        },
        {
          day: 16,
          merchant: 'Fish Thali Beach',
          vpa: 'fishthali.goa@okhdfc',
          amount: '1860.00',
          account: 'debit',
          slug: 'travel/meals',
          via: 'USER',
        },
        {
          day: 18,
          merchant: 'Calangute Market',
          vpa: 'calangute.market@ybl',
          amount: '1450.00',
          account: 'debit',
          slug: 'travel/souvenirs',
          via: 'USER',
        },
      ];
      for (const item of trip) {
        on(item.day, (date) => {
          add(date, { ...item, sticky: true }, true);
        });
      }
    }

    // A few days with nothing variable on them, so the heatmap has quiet squares.
    const quiet = new Set<string>();
    for (const day of days) {
      const n = Number(day.slice(8));
      if (n <= 12) continue;
      if (weekday(day) === 0 || rng() < 0.12) quiet.add(day);
      if (quiet.size >= 4) break;
    }

    const target = 80 + Math.floor(rng() * 18);
    const placeDaily = (date: string) => {
      const spot = pickSpot(rng);
      // A few teas are exactly ten rupees.
      const amount =
        spot.merchant === 'CHAI POINT' && rng() < 0.18
          ? '10.00'
          : rupees(rng, spot.lo, spot.hi, spot.paise);
      add(date, { ...spot, amount }, false);
    };

    const pool = () => days.filter((d) => !quiet.has(d));
    let guard = 0;
    while (rows.length < target && guard < 400) {
      guard += 1;
      const choices = pool();
      const date = pick(rng, choices.length > 0 ? choices : days);
      // Weekdays are busier: reroll a Sunday half the time.
      if (weekday(date) === 0 && rng() < 0.5 && choices.length > 1) continue;
      placeDaily(date);
    }

    const floor =
      month < endMonth || Number(today.slice(8)) >= 18 ? 70 : Math.max(24, days.length * 3);
    while (rows.length < floor) {
      placeDaily(pick(rng, days));
    }

    if (month === endMonth) {
      const recentDay = days.at(-1) ?? today;
      const earlier = days.at(-3) ?? recentDay;
      add(
        recentDay,
        {
          merchant: 'CHAI POINT',
          vpa: 'chaipoint.indiranagar@ybl',
          amount: '10.00',
          account: 'debit',
          slug: null,
          via: null,
        },
        true,
      );
      add(
        earlier,
        {
          merchant: LONG_MERCHANT,
          vpa: 'muthukumaran.medicals@okicici',
          amount: '86.00',
          account: 'debit',
          slug: null,
          via: null,
        },
        true,
      );
      add(
        recentDay,
        {
          merchant: 'Rahul Menon',
          vpa: 'rahul.menon@okaxis',
          amount: '1500.00',
          direction: 'CREDIT',
          account: 'salary',
          slug: null,
          via: null,
        },
        true,
      );
    }

    const kept = rows.filter((r) => r.keep);
    const daily = rows.filter((r) => !r.keep);
    while (kept.length + daily.length > 110 && daily.length > 0) daily.shift();
    const monthRows = [...kept, ...daily].map((row) => ({
      date: row.date,
      merchant: row.merchant,
      vpa: row.vpa,
      amount: row.amount,
      direction: row.direction,
      account: row.account,
      slug: row.slug,
      taggedBy: row.taggedBy,
    }));
    monthRows.sort((a, b) => a.date.localeCompare(b.date) || a.merchant.localeCompare(b.merchant));
    all.push(...monthRows);

    const count = monthRows.length;
    if (count < floor || count > 110) {
      throw new Error(`Demo month ${month} has ${count} payments (wanted ${floor}–110).`);
    }
  }

  assertLedger(all, travelMonth);
  return all;
}

function assertLedger(drafts: readonly DemoDraft[], travelMonth: string): void {
  const problems: string[] = [];
  let travelNet = 0;
  let sawTravel = false;
  const byMonth = new Map<string, { net: number }>();
  for (const row of drafts) {
    const month = row.date.slice(0, 7);
    const bucket = byMonth.get(month) ?? { net: 0 };
    const paise = toPaise(row.amount);
    const movement = isMovement(row.slug);
    if (row.direction === 'CREDIT' && !movement) bucket.net += paise;
    if (row.direction === 'DEBIT') bucket.net -= paise;
    byMonth.set(month, bucket);
    if (
      row.direction === 'CREDIT' &&
      row.slug &&
      !row.slug.startsWith('income/') &&
      !isMovement(row.slug)
    ) {
      problems.push(`${row.date} credit ${row.merchant} uses ${row.slug}`);
    }
    if (row.direction === 'DEBIT' && row.slug?.startsWith('income/')) {
      problems.push(`${row.date} debit ${row.merchant} uses ${row.slug}`);
    }
    if ((row.taggedBy === null) !== (row.slug === null)) {
      problems.push(`${row.date} ${row.merchant} tag and category disagree`);
    }
  }
  for (const [month, bucket] of byMonth) {
    if (month === travelMonth) {
      sawTravel = true;
      travelNet = bucket.net;
    } else if (bucket.net <= 0) {
      problems.push(`${month} net is not positive`);
    }
  }
  if (!sawTravel || travelNet >= 0) problems.push(`travel month ${travelMonth} is not negative`);
  if (!drafts.some((d) => d.amount === '10.00')) problems.push('missing a 10 rupee payment');
  if (!drafts.some((d) => d.merchant.length > 40)) problems.push('missing a long merchant name');
  if (!drafts.some((d) => d.taggedBy === null)) problems.push('missing an untagged payment');
  if (!drafts.some((d) => d.taggedBy === 'RULE')) problems.push('missing an auto-tagged payment');
  if (!drafts.some((d) => d.taggedBy === 'USER')) problems.push('missing a hand-tagged payment');
  if (!drafts.some((d) => d.taggedBy === 'AI')) problems.push('missing an ai-tagged payment');
  if (problems.length > 0) throw new Error(`Demo ledger failed checks: ${problems.join('; ')}`);
}
