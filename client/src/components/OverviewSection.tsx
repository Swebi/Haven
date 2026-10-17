import { Component, lazy, Suspense, type ReactNode } from 'react';
import { formatAmount, formatMonthAbbr, formatMonthShort } from '@/lib/format';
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
  /** The accounts and cards block: the left third on desktop, above the chart on mobile. */
  children?: ReactNode;
}

const isZero = (amount: string) => /^-?0+(\.0+)?$/.test(amount);
const MINUS = String.fromCharCode(0x2212);

/**
 * 01 overview: six months of in and out bars, and under them one quiet line with the selected
 * month's in, out and net. "out" is the summary's "spent" for the same month; both come from
 * the API's one cash-flow function.
 */
export function OverviewSection({ month, overview, error, onRetry, onSelect, children }: Props) {
  const window = overview?.window ?? null;
  const inWindow = window?.some((m) => m.month === month) ?? false;
  // A month inside the window already has its row (the same computation), so the line moves
  // the moment the selection does. Older months wait for `selected`; until it arrives the
  // previous numbers stay, dimmed.
  const stats: CashflowMonth | null =
    overview?.selected.month === month
      ? overview.selected
      : (window?.find((m) => m.month === month) ?? overview?.selected ?? null);
  const settled = stats?.month === month;
  // Every amount is a sum of positive payments, so an all-zero window has no payments.
  const empty = window !== null && window.every((m) => isZero(m.incoming) && isZero(m.outgoing));

  return (
    <section aria-labelledby="overview-heading" className="space-y-8">
      <SectionLabel index="01" id="overview-heading">
        overview
      </SectionLabel>

      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-0">
        <div className="min-w-0 md:pr-8">{children}</div>
        {error && !overview ? (
          <div className="md:border-hairline min-w-0 md:border-l md:pl-8">
            <InlineError message={`The overview did not load: ${error}`} onRetry={onRetry} />
          </div>
        ) : (
          <div className="md:border-hairline min-w-0 md:border-l md:pl-8">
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
                {window && <ScreenReaderTable window={window} />}
              </figure>
            )}
            {stats ? (
              <MonthLine stats={stats} dimmed={!settled} />
            ) : (
              <Skeleton className="mt-3 h-4 w-full max-w-md" />
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * "oct · in ₹75,131.70 · out ₹33,110.08 · net +₹42,021.62". The dots before in and out are
 * the chart's legend. Each segment stays whole, so a narrow screen wraps between segments.
 */
function MonthLine({ stats, dimmed }: { stats: CashflowMonth; dimmed: boolean }) {
  const negative = stats.net.startsWith('-');
  const positive = !negative && !isZero(stats.net);

  return (
    <p
      className={cn(
        'mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 font-mono text-xs transition-opacity duration-200',
        dimmed && 'opacity-60',
      )}
    >
      <span className="text-muted-foreground">{formatMonthAbbr(stats.month)}</span>
      <Sep />
      <Figure label="in" dot={SERIES_DOT.incoming} amount={stats.incoming} />
      <Sep />
      <Figure label="out" dot={SERIES_DOT.outgoing} amount={stats.outgoing} />
      <Sep />
      <Figure
        label="net"
        sign={positive ? <span className="text-brand">+</span> : negative ? MINUS : null}
        amount={stats.net.replace(/^-/, '')}
      />
    </p>
  );
}

function Sep() {
  return (
    <span aria-hidden="true" className="text-muted-foreground">
      ·
    </span>
  );
}

function Figure({
  label,
  dot,
  sign = null,
  amount,
}: {
  label: string;
  dot?: string;
  sign?: ReactNode;
  amount: string;
}) {
  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      {dot && (
        <span
          aria-hidden="true"
          className={cn('size-1.5 shrink-0 self-center rounded-full', dot)}
        />
      )}
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">
        {sign}
        <span className="text-currency">₹</span>
        <AmountCountUp amount={amount} rollIn={false} />
      </span>
    </span>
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
