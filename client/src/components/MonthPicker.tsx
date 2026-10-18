import { ChevronDown, ChevronLeft, ChevronRight } from '@/components/icons/lucide';
import { memo, Fragment } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenuContent,
  DropdownMenu,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatMonthShort } from '@/lib/format';
import type { MonthInfo } from '@/lib/types';
import { cn } from '@/lib/utils';

interface Props {
  /** Months that have payments, newest first. */
  months: MonthInfo[];
  /** The range's month when the range is exactly one calendar month, else null. */
  value: string | null;
  /** Where the arrows step from: `value`, or the month a custom range ends in. */
  anchor: string;
  /** Selects that whole month as the range. */
  onChange: (month: string) => void;
}

/**
 * The quick, month-wise way to set the range (the overview chart is the other; RangePicker
 * next to it does custom ranges). Arrows step through months that have payments; from a custom
 * range they step from the month it ends in, and "next" can land on that month itself.
 * Neighbours are found by order, not by position in the list.
 */
export const MonthPicker = memo(function MonthPicker({ months, value, anchor, onChange }: Props) {
  const older = months.find((m) => m.month < anchor);
  const newer = months
    .filter((m) => (value === null ? m.month >= anchor : m.month > anchor))
    .at(-1);
  const label = value === null ? 'month' : formatMonthShort(value).toLowerCase();
  const years = new Map<string, MonthInfo[]>();
  for (const m of months) {
    const y = m.month.slice(0, 4);
    years.set(y, [...(years.get(y) ?? []), m]);
  }

  return (
    <div
      className="border-hairline inline-flex items-center rounded-full border"
      role="group"
      aria-label="month"
    >
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="previous month"
        disabled={!older}
        onClick={() => {
          if (older) onChange(older.month);
        }}
      >
        <ChevronLeft strokeWidth={1.5} />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className={cn('min-w-[6.5rem] tabular-nums', value === null && 'text-muted-foreground')}
            aria-label={value === null ? 'choose a month' : `choose month, ${label} selected`}
          >
            {label}
            <ChevronDown strokeWidth={1.5} className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-80 min-w-48">
          {months.length === 0 && (
            <p className="text-muted-foreground px-2 py-1.5 text-sm">nothing imported yet.</p>
          )}
          <DropdownMenuRadioGroup value={value ?? ''} onValueChange={onChange}>
            {[...years].map(([year, list], i) => (
              <Fragment key={year}>
                {i > 0 && <DropdownMenuSeparator />}
                <DropdownMenuLabel className="label-mono">{year}</DropdownMenuLabel>
                {list.map((m) => (
                  <DropdownMenuRadioItem
                    key={m.month}
                    value={m.month}
                    className="font-mono text-xs"
                  >
                    <span className="flex-1">{formatMonthShort(m.month).toLowerCase()}</span>
                    <span className="text-muted-foreground tabular-nums">{m.count}</span>
                  </DropdownMenuRadioItem>
                ))}
              </Fragment>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="next month"
        disabled={!newer}
        onClick={() => {
          if (newer) onChange(newer.month);
        }}
      >
        <ChevronRight strokeWidth={1.5} />
      </Button>
    </div>
  );
});
