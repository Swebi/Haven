import { formatRupees, formatVendor } from '@/lib/format';
import type { QuipStats } from '@/lib/types';

/**
 * The jokes on the sync screen. Voice: affectionate teasing, dry, short, lowercase-friendly,
 * never mean. Keep these away from debt, health, medical vendors and anything sad, and keep
 * names and amounts out of the generic lines. A quip with `when` only appears when it is true
 * for this user; its text may use their stats.
 */
export interface Quip {
  text: string | ((stats: QuipStats) => string);
  when?: (stats: QuipStats) => boolean;
}

const generic = (lines: string[]): Quip[] => lines.map((text) => ({ text }));

const GENERIC: Quip[] = generic([
  'reading your emails. judging gently.',
  "another coffee. of course there's another coffee.",
  'counting the small payments. they add up, you know.',
  'asking your bank nicely.',
  'i see another pair of sneakers in there.',
  'doing math. regretting nothing.',
  'almost done. the suspense is mostly mine.',
  'dusting off the receipts.',
  'sorting the "treat yourself" from the "needed it".',
  'every upi payment tells a story. some are very short.',
  'tapping phones against ledgers.',
  'your money has been busy. i am taking notes.',
  'looking for the one payment you forgot about.',
  'lining up the numbers, shortest first.',
  'no judgement. okay, a little judgement.',
  'someone had a very productive month of tapping.',
  'finding every little "pay" button you pressed.',
  'folding your payments into neat little rows.',
  'checking the corners of your inbox.',
  'teaching the numbers to sit still.',
  'a snack here, a ride there. the usual cast.',
  'it takes a village to track a latte.',
  'asking each payment where it was going.',
  'your future self will thank you for tagging these.',
  'counting. recounting. pretending to be calm.',
  'the bank sends a lot of emails. i read them all.',
  'one email at a time. no rush. okay, a little rush.',
  'making a tidy pile of tiny payments.',
  'listening for the ping of every payment.',
  'chasing decimals around the page.',
  'your wallet says hi.',
  'the ledger is warming up.',
  'fetching the good stuff. and the chai stuff.',
  'every rupee is accounted for, or at least introduced.',
  'sharpening the pencil.',
  'finding patterns. you have a few.',
  'bookmarking the ones you will want to tag.',
  'peeking at the totals. no spoilers yet.',
  'this is the fun part. for me anyway.',
  'shuffling receipts into chronological order.',
]);

const EMPTY_STATS: QuipStats = {
  month: '',
  payments: 0,
  flags: {},
  topVendor: null,
  smallPayments: 0,
  biggest: null,
  busiestWeekday: null,
};

const known = (flag: string) => (s: QuipStats) => s.flags[flag] === true;

const CONDITIONAL: Quip[] = [
  { text: 'you spend way too much on swiggy.', when: known('swiggy') },
  { text: 'zomato again? the delivery folks know your name.', when: known('zomato') },
  { text: 'the amazon box count is looking healthy.', when: known('amazon') },
  { text: 'uber rides this month. the meter does not lie.', when: known('uber') },
  { text: 'blinkit in ten minutes. it shows.', when: known('blinkit') },
  { text: 'zepto got a visit too. i noticed.', when: known('zepto') },
  { text: 'chai money is real money. i see you.', when: known('chai') },
  {
    text: (s) =>
      `${s.topVendor ? formatVendor(s.topVendor.name) : 'someone'} again. ${s.topVendor?.count ?? 0} times this month.`,
    when: (s) => s.topVendor !== null,
  },
  {
    text: (s) => `${s.smallPayments} payments under ₹100. small spends, big energy.`,
    when: (s) => s.smallPayments >= 5,
  },
  {
    text: (s) =>
      `biggest one this month: ${formatRupees(s.biggest?.amount ?? '0').replace(/\.00$/, '')} to ${s.biggest ? formatVendor(s.biggest.merchant) : 'someone'}. bold.`,
    when: (s) => s.biggest !== null && s.payments >= 5,
  },
  {
    text: (s) => `${s.busiestWeekday ?? 'some day'}s are doing a lot of work.`,
    when: (s) => s.busiestWeekday !== null,
  },
];

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

function resolve(quip: Quip, stats: QuipStats): string {
  return typeof quip.text === 'function' ? quip.text(stats) : quip.text;
}

/**
 * Deals lines in a shuffled order, never the same line twice in a row. Lines that are
 * true for this user are dealt first and alternate with the generic pool, so the screen
 * feels personal as soon as the stats arrive.
 */
export class QuipDeck {
  private queue: string[] = [];
  private last: string | null = null;
  private stats: QuipStats | null = null;

  /** With no payments yet (a first sync), only the generic pool is used. */
  setStats(stats: QuipStats | null): void {
    this.stats = stats && stats.payments > 0 ? stats : null;
    this.queue = [];
  }

  next(): string {
    if (this.queue.length === 0) this.refill();
    const line = this.queue.shift() ?? 'reading your emails. judging gently.';
    this.last = line;
    return line;
  }

  private refill(): void {
    const stats = this.stats;
    const general = shuffle(GENERIC.map((q) => resolve(q, EMPTY_STATS)));
    const personal = stats
      ? shuffle(CONDITIONAL.filter((q) => q.when?.(stats) ?? true).map((q) => resolve(q, stats)))
      : [];
    const dealt: string[] = [];
    while (personal.length > 0 || general.length > 0) {
      const a = personal.shift();
      if (a !== undefined) dealt.push(a);
      const b = general.shift();
      if (b !== undefined) dealt.push(b);
    }
    // Never open a new pass with the line that closed the last one.
    if (dealt[0] === this.last && dealt.length > 1) dealt.push(dealt.shift() as string);
    this.queue = dealt;
  }
}

export const QUIP_INTERVAL_MS = 2800;
