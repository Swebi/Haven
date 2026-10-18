import { cn } from '@/lib/utils';

/** A flat placeholder block. `index` staggers the breathing so a column reads as a wave. */
export function Skeleton({
  className,
  index = 0,
  style,
}: {
  className?: string;
  index?: number;
  style?: React.CSSProperties;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn('skeleton block', className)}
      style={{ ...style, '--i': index } as React.CSSProperties}
    />
  );
}

/** `below`: what sits under the hero in the left column (the heatmap, with its own skeleton). */
export function SummarySkeleton({ below }: { below?: React.ReactNode }) {
  return (
    <div
      className="grid gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16"
      role="status"
      aria-label="loading the summary"
    >
      <div className="flex min-w-0 flex-col gap-10">
        <div className="space-y-4">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-[clamp(3.5rem,13vw,8rem)] w-full max-w-md" index={1} />
          <Skeleton className="h-3 w-32" index={2} />
        </div>
        {below}
      </div>
      <div className="space-y-3 self-start">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-4 w-full" index={i + 2} />
        ))}
      </div>
    </div>
  );
}

export function TransactionsSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <ul aria-busy="true" aria-label="loading payments">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="border-hairline flex items-center gap-4 border-b py-4">
          <Skeleton className="h-3 w-12" index={i} />
          <Skeleton className="h-3 flex-1" index={i + 1} />
          <Skeleton className="h-3 w-16" index={i + 2} />
        </li>
      ))}
    </ul>
  );
}
