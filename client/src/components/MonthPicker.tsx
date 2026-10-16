import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatMonthShort } from '@/lib/format';
import type { MonthInfo } from '@/lib/types';

interface Props {
  months: MonthInfo[];
  value: string;
  onChange: (month: string) => void;
}

/** Months come newest first. Arrows step through months that have payments. */
export function MonthPicker({ months, value, onChange }: Props) {
  const index = months.findIndex((m) => m.month === value);
  const older = index === -1 ? undefined : months[index + 1];
  const newer = index > 0 ? months[index - 1] : undefined;

  return (
    <div className="flex items-center">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Previous month"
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
            className="min-w-[7.5rem] tabular-nums"
            aria-label="Choose month"
          >
            {formatMonthShort(value)}
            <ChevronDown strokeWidth={1.5} className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="max-h-80 min-w-52">
          <DropdownMenuLabel className="label-mono">months with payments</DropdownMenuLabel>
          {months.length === 0 && (
            <p className="text-muted-foreground px-2 py-1.5 text-sm">Nothing imported yet.</p>
          )}
          <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
            {months.map((m) => (
              <DropdownMenuRadioItem key={m.month} value={m.month} className="font-mono text-xs">
                <span className="flex-1">{formatMonthShort(m.month)}</span>
                <span className="text-muted-foreground tabular-nums">{m.count}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Next month"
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
