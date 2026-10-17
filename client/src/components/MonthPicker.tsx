import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Fragment } from 'react';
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

interface Props {
  /** Months that have payments, newest first. */
  months: MonthInfo[];
  value: string;
  onChange: (month: string) => void;
}

/**
 * The accessible way to change the one selected month (the overview chart is the other).
 * Arrows step through months that have payments. The value may be a month without any
 * (picked from the chart), so neighbours are found by order, not by position in the list.
 */
export function MonthPicker({ months, value, onChange }: Props) {
  const older = months.find((m) => m.month < value);
  const newer = months.filter((m) => m.month > value).at(-1);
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
            className="min-w-[6.5rem] tabular-nums"
            aria-label={`choose month, ${formatMonthShort(value).toLowerCase()} selected`}
          >
            {formatMonthShort(value).toLowerCase()}
            <ChevronDown strokeWidth={1.5} className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-80 min-w-48">
          {months.length === 0 && (
            <p className="text-muted-foreground px-2 py-1.5 text-sm">nothing imported yet.</p>
          )}
          <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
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
}
