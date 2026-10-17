import { Component, lazy, Suspense, type ReactNode } from 'react';
import { formatAmount, formatMonthAbbr, formatMonthShort, plural } from '@/lib/format';
import { SERIES_DOT } from '@/lib/chartTheme';
import type { CashflowMonth, Overview } from '@/lib/types';
import { cn } from '@/lib/utils';
import { AmountCountUp } from './CountUp';
import { SectionLabel } from './SectionLabel';
import { Skeleton } from './Skeleton';
import { InlineError } from './SummarySection';

// echarts is large: the chart chunk loads after the first paint, behind a skeleton.
const OverviewChart = lazy(() => import('./OverviewChart'));

interface Props {
  /** The one selected month. */
  month: string;
  overview: Overview | null;
  error: string | null;
  onRetry: () => void;
  onSelect: (month: string) => void;
  /** The accounts and cards row, under the stats and chart. */
  children?: ReactNode;
}

const isZero = (amount: string) => /^-?0+(\.0+)?$/.test(amount);
const MINUS = String.fromCharCode(0x2212);

/**
 * 01 overview: in, out and net for the selected month, next to six months of bars. "out" is
 * the summary's "spent" for the same month; both come from the API's one cash-flow function.
 */
export function OverviewSection({ month, overview, error, onRetry, onSelect, children }: Props) {
  const window = overview?.window ?? null;
  const inWindow = window?.some((m) => m.month === month) ?? false;
  // A month inside the window already has its row (the same computation), so the stats move
  // the moment the selection does. Older months wait for `selected`; until it arrives the
  // previous numbers stay, dimmed.
  const stats: CashflowMonth | null =
    overview?.selected.month === month
      ? overview.selected
      : (window?.find((m) => m.month === month) ?? overview?.selected ?? null);
  const settled = stats?.month === month;
  const empty = window !== null && window.every((m) => m.incomingCount + m.outgoingCount === 0);
  const abbr = formatMonthAbbr(stats?.month ?? month);

  return (
    <section aria-labelledby="overview-heading" className="space-y-8">
      <SectionLabel
        index="01"
        id="overview-heading"
        aside={
          <span className="label-mono whitespace-nowrap">
            last 6 months
            {inWindow && ` · ${formatMonthShort(month).toLowerCase()} selected`}
          </span>
        }
      >
        overview
      </SectionLabel>

      {error && !overview ? (
        <InlineError message={`The overview did not load: ${error}`} onRetry={onRetry} />
      ) : (
        <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-0">
          <div
            className={cn(
              'grid grid-cols-3 gap-3 transition-opacity duration-200 md:grid-cols-1 md:content-center md:gap-8 md:pr-10',
              !settled && stats && 'opacity-60',
            )}
          >
            {stats ? (
              <>
                <Stat
                  label={`in · ${abbr}`}
                  dot={SERIES_DOT.incoming}
                  amount={stats.incoming}
                  count={stats.incomingCount}
                  untagged={stats.incomingUntagged}
                />
                <Stat
                  label={`out · ${abbr}`}
                  dot={SERIES_DOT.outgoing}
                  amount={stats.outgoing}
                  count={stats.outgoingCount}
                  untagged={stats.outgoingUntagged}
                />
                <Stat label={`net · ${abbr}`} amount={stats.net} signed />
              </>
            ) : (
              [0, 1, 2].map((i) => (
                <div key={i} className="space-y-3">
                  <Skeleton className="h-3 w-16" index={i} />
                  <Skeleton className="h-8 w-full max-w-40" index={i + 1} />
                </div>
              ))
            )}
          </div>

          <div className="md:border-hairline min-w-0 md:border-l md:pl-10">
            {empty ? (
              <p className="text-muted-foreground flex h-56 items-center font-mono text-xs sm:h-64">
                no payments yet. sync to pull your emails.
              </p>
            ) : (
              <figure aria-label="Money in and out per month for the last 6 months. Use the month picker in the summary section to change the month.">
                <div className="h-56 sm:h-64" aria-hidden="true">
                  <ChartBoundary>
                    <Suspense fallback={<ChartFallback />}>
                      <OverviewChart
                        window={window}
                        highlight={inWindow ? month : null}
                        onSelect={onSelect}
                      />
                    </Suspense>
                  </ChartBoundary>
                </div>
                <figcaption className="label-mono mt-2">hatched = this month so far</figcaption>
                {window && <ScreenReaderTable window={window} />}
              </figure>
            )}
          </div>
        </div>
      )}
      {children}
    </section>
  );
}

function Stat({
  label,
  dot,
  amount,
  count,
  untagged,
  signed = false,
}: {
  label: string;
  dot?: string;
  amount: string;
  count?: number;
  untagged?: string;
  signed?: boolean;
}) {
  const negative = amount.startsWith('-');
  const positive = !negative && !isZero(amount);

  return (
    <div className="min-w-0">
      <p className="label-mono flex items-center gap-2 normal-case">
        {dot && <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', dot)} />}
        {label}
      </p>
      <p
        className={cn(
          'type-display mt-2 truncate text-[clamp(0.95rem,4.1vw,1.75rem)] md:mt-3 md:text-[clamp(2rem,3vw,2.5rem)]',
          signed && positive && 'text-brand',
        )}
      >
        {signed && (positive ? '+' : negative ? MINUS : '')}
        <span className={cn(!(signed && positive) && 'text-currency')}>₹</span>
        <AmountCountUp amount={amount.replace(/^-/, '')} />
      </p>
      {count !== undefined && (
        <p className="text-muted-foreground mt-2 font-mono text-[11px] md:text-xs">
          {plural(count, 'payment')}
          {untagged && !isZero(untagged) && (
            <span className="hidden sm:inline"> · ₹{formatAmount(untagged)} untagged</span>
          )}
        </p>
      )}
    </div>
  );
}

/** A failed chart chunk (offline, a new deploy) must not take the ledger down with it. */
class ChartBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p className="text-muted-foreground flex h-full items-center font-mono text-xs">
        the chart did not load. reload the page to try again.
      </p>
    ) : (
      this.props.children
    );
  }
}

/** Same footprint as the chart, so swapping in the real chart never shifts the layout. */
function ChartFallback() {
  return (
    <div className="flex h-full items-end gap-3 pt-10 pb-6" role="status" aria-label="Loading">
      {[0.5, 0.7, 0.4, 0.8, 0.6, 0.9].map((h, i) => (
        <Skeleton key={i} className="flex-1" index={i} style={{ height: `${h * 100}%` }} />
      ))}
    </div>
  );
}

/** The canvas is not keyboard or screen-reader accessible; this table carries the numbers. */
function ScreenReaderTable({ window }: { window: CashflowMonth[] }) {
  return (
    <table className="sr-only">
      <caption>Money in and out per month</caption>
      <thead>
        <tr>
          <th scope="col">Month</th>
          <th scope="col">In</th>
          <th scope="col">Out</th>
          <th scope="col">Net</th>
        </tr>
      </thead>
      <tbody>
        {window.map((m) => (
          <tr key={m.month}>
            <th scope="row">{formatMonthShort(m.month)}</th>
            <td>₹{formatAmount(m.incoming)}</td>
            <td>₹{formatAmount(m.outgoing)}</td>
            <td>₹{formatAmount(m.net)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
