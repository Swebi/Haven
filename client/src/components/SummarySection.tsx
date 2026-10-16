import { formatAmount, formatMonth, plural } from '@/lib/format';
import type { Summary } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Dot } from './Dot';
import { SectionLabel } from './SectionLabel';

interface Props {
  month: string;
  summary: Summary | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

/** Bar widths are a visual ratio only, so converting to Number here is fine. */
function share(amount: string, max: string): number {
  const m = Number(max);
  return m > 0 ? Math.max(0.5, (Number(amount) / m) * 100) : 0;
}

export function SummarySection({ month, summary, loading, error, onRetry }: Props) {
  const untagged = summary?.categories.find((c) => c.category === null);
  const largest = summary?.categories[0]?.amount ?? '0';

  return (
    <section aria-labelledby="summary-heading" className="space-y-8">
      <SectionLabel index="01" id="summary-heading">
        summary
      </SectionLabel>

      {error ? (
        <InlineError
          message={`The summary for ${formatMonth(month)} did not load: ${error}`}
          onRetry={onRetry}
        />
      ) : !summary ? (
        <div className="space-y-4" aria-busy="true">
          <div className="bg-muted h-20 w-64 animate-pulse rounded-md" />
          <div className="bg-muted h-3 w-48 animate-pulse rounded" />
        </div>
      ) : (
        <div
          className={cn(
            'grid gap-10 transition-opacity md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16',
            loading && 'opacity-60',
          )}
        >
          <div>
            <p className="label-mono">spent in {formatMonth(month).toLowerCase()}</p>
            <p className="mt-3 type-display text-[clamp(3.5rem,13vw,8rem)]">
              <span className="text-muted-foreground">₹</span>
              {formatAmount(summary.total)}
            </p>
            <p className="text-muted-foreground mt-4 font-mono text-xs">
              {plural(summary.count, 'payment')}
              {untagged && (
                <>
                  {' · '}
                  <span className="text-brand">{untagged.count} untagged</span>
                </>
              )}
            </p>
          </div>

          {summary.categories.length === 0 ? (
            <p className="text-muted-foreground self-end text-sm">
              No debits in {formatMonth(month)}. Pick another month, or rescan this one from the
              sync menu.
            </p>
          ) : (
            <ul className="self-end">
              {summary.categories.map((c) => (
                <li
                  key={c.label}
                  className="border-hairline grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-4 border-b py-2.5 last:border-b-0"
                >
                  <span className="flex min-w-0 items-center gap-2 text-sm">
                    <Dot tone={c.category === null ? 'accent' : 'neutral'} />
                    <span
                      className={cn('truncate', c.category === null && 'text-muted-foreground')}
                    >
                      {c.label}
                    </span>
                  </span>
                  <span className="bg-hairline h-px" aria-hidden="true">
                    <span
                      className={cn(
                        'block h-px',
                        c.category === null ? 'bg-brand' : 'bg-foreground',
                      )}
                      style={{ width: `${share(c.amount, largest)}%` }}
                    />
                  </span>
                  <span className="text-right font-mono text-xs tabular-nums">
                    {formatAmount(c.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

export function InlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 py-6" role="alert">
      <p className="flex items-center gap-2 text-sm">
        <Dot tone="danger" /> {message}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="focus-visible:ring-ring/50 rounded-sm font-mono text-xs underline underline-offset-4 outline-none focus-visible:ring-[3px]"
      >
        try again
      </button>
    </div>
  );
}
