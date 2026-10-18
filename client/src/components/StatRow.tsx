import { formatMonthAbbr } from '@/lib/format';
import type { CashflowMonth } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AmountCountUp, CountUp } from './CountUp';

const isZero = (amount: string) => /^-?0+(\.0+)?$/.test(amount);
const MINUS = String.fromCharCode(0x2212);

/**
 * In, out and net for the selected month and account scope, directly under the chart. Three
 * cells split by hairlines, each a mono label, the amount in the display type and the payment
 * count. The month shows once, as a lead-in. No dots (the chart legend carries the colours) and
 * nothing about untagged payments. "out" is the summary's "spent" (one cash-flow function).
 * Under 640px the cells become rows: label and count left, amount right.
 */
export function StatRow({ stats, dimmed }: { stats: CashflowMonth; dimmed: boolean }) {
  const negative = stats.net.startsWith('-');
  const positive = !negative && !isZero(stats.net);

  return (
    <div
      className={cn(
        'mt-3 transition-opacity duration-200 sm:flex sm:items-start sm:gap-6',
        dimmed && 'opacity-60',
      )}
    >
      <p className="label-mono pb-1 sm:pt-1 sm:pb-0">{formatMonthAbbr(stats.month)}</p>
      <dl className="divide-hairline grid min-w-0 flex-1 divide-y sm:flex sm:divide-x sm:divide-y-0">
        <Cell label="in" amount={stats.incoming} count={stats.incomingCount} />
        <Cell label="out" amount={stats.outgoing} count={stats.outgoingCount} />
        <Cell
          label="net"
          amount={stats.net.replace(/^-/, '')}
          sign={positive ? '+' : negative ? MINUS : ''}
          positive={positive}
          count={stats.incomingCount + stats.outgoingCount}
        />
      </dl>
    </div>
  );
}

function Cell({
  label,
  amount,
  count,
  sign = '',
  positive = false,
}: {
  label: string;
  amount: string;
  count: number;
  sign?: string;
  /** Net above zero: the whole figure in sage. */
  positive?: boolean;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-2.5 [grid-template-areas:'label_amount''count_amount'] sm:flex-auto sm:grid-cols-1 sm:px-5 sm:py-0 sm:[grid-template-areas:'label''amount''count'] sm:first:pl-0">
      <dt className="text-muted-foreground font-mono text-xs [grid-area:label]">{label}</dt>
      <dd
        className={cn(
          'type-display text-right text-[22px] [overflow-wrap:anywhere] [grid-area:amount] sm:mt-1.5 sm:text-left sm:text-[clamp(24px,2.2vw,32px)] sm:whitespace-nowrap',
          positive && 'text-brand',
        )}
      >
        {sign}
        <span className={cn(!positive && 'text-currency')}>₹</span>
        <AmountCountUp amount={amount} rollIn={false} />
      </dd>
      <dd className="text-muted-foreground font-mono text-[11px] [grid-area:count] sm:mt-1.5">
        <CountUp value={count} /> {count === 1 ? 'payment' : 'payments'}
      </dd>
    </div>
  );
}
