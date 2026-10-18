import { startOfMonth, subMonths } from 'date-fns';
import { CalendarDays } from '@/components/icons/lucide';
import { memo, useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/lazy-chunks';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { fromLocalDate, toLocalDate, type DayRange } from '@/lib/day';
import { isMonthRange, presets, rangeLabel, sameRange } from '@/lib/range';
import { cn } from '@/lib/utils';

interface Props {
  /** The committed range (from the URL). */
  value: DayRange;
  /** Today in IST; no day after it can be picked. */
  today: string;
  /** The first payment's day; no day before it can be picked. */
  firstDate: string | null;
  onChange: (range: DayRange) => void;
}

/** The month the calendar opens on: both ends in view where two months fit. */
function monthFor(range: DayRange, twoMonths: boolean): Date {
  const from = startOfMonth(toLocalDate(range.from));
  if (!twoMonths) return from;
  const beforeTo = startOfMonth(subMonths(toLocalDate(range.to), 1));
  return from < beforeTo ? from : beforeTo;
}

/**
 * The ONE range control. Presets commit at once; a custom range is a draft until "apply", so a
 * half-picked range never refetches. Escape or an outside click drops the draft.
 */
export const RangePicker = memo(function RangePicker({ value, today, firstDate, onChange }: Props) {
  const twoMonths = useMediaQuery('(min-width: 640px)');
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>(undefined);
  const [month, setMonth] = useState<Date>(() => monthFor(value, twoMonths));

  const list = presets(today, firstDate);
  const label = rangeLabel(value, today, firstDate);
  // A whole month is already named by the month picker beside it: show only the icon then.
  const iconOnly = isMonthRange(value, today);
  const complete = draft?.from && draft.to ? { from: draft.from, to: draft.to } : null;
  const draftRange = complete
    ? { from: fromLocalDate(complete.from), to: fromLocalDate(complete.to) }
    : null;
  // The highlighted preset follows the draft while one is complete, else the committed range.
  const shown = draftRange ?? value;

  function onOpenChange(next: boolean) {
    // Opening starts from the committed range; closing (Escape, outside click) drops the draft.
    if (next) {
      setDraft({ from: toLocalDate(value.from), to: toLocalDate(value.to) });
      setMonth(monthFor(value, twoMonths));
    }
    setOpen(next);
  }

  function choose(range: DayRange) {
    setDraft({ from: toLocalDate(range.from), to: toLocalDate(range.to) });
    setMonth(monthFor(range, twoMonths));
    onChange(range);
  }

  const disabled = [
    { after: toLocalDate(today) },
    ...(firstDate ? [{ before: toLocalDate(firstDate) }] : []),
  ];

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size={iconOnly ? 'icon-sm' : 'sm'}
          className={cn('tabular-nums', !iconOnly && 'px-3')}
          aria-label={`date range: ${label}. choose a custom range`}
        >
          <CalendarDays className="text-muted-foreground" />
          {!iconOnly && label}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex w-auto max-w-[calc(100vw-2rem)] p-0"
        aria-label="choose a date range"
      >
        <ul className="border-hairline flex shrink-0 flex-col gap-0.5 border-r p-1.5 sm:w-36 sm:p-2">
          {list.map((p) => {
            const active = sameRange(p.range, shown);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    choose(p.range);
                  }}
                  className={cn(
                    'hover:bg-muted focus-visible:outline-ring w-full rounded-full px-2 py-1.5 text-left font-mono text-[11px] whitespace-nowrap outline-hidden transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid sm:px-2.5 sm:text-xs',
                    active
                      ? 'text-brand bg-brand/10 hover:bg-brand/15'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {p.label}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex min-w-0 flex-col p-2 sm:p-3">
          <Calendar
            mode="range"
            required
            resetOnSelect
            selected={draft}
            onSelect={setDraft}
            month={month}
            onMonthChange={setMonth}
            numberOfMonths={twoMonths ? 2 : 1}
            showOutsideDays={false}
            weekStartsOn={1}
            startMonth={firstDate ? toLocalDate(firstDate) : undefined}
            endMonth={toLocalDate(today)}
            disabled={disabled}
            classNames={{
              day: 'size-8 sm:size-9',
              day_button: 'size-8 sm:size-9',
              weekday: 'size-8 sm:size-9',
            }}
          />
          <div className="border-hairline mt-2 flex items-center justify-between gap-3 border-t pt-2">
            <span
              className="text-muted-foreground truncate font-mono text-[11px] tabular-nums"
              aria-live="polite"
            >
              {draftRange ? rangeLabel(draftRange, today, firstDate) : 'pick the last day'}
            </span>
            <Button
              size="xs"
              className="px-3"
              disabled={draftRange === null}
              onClick={() => {
                if (draftRange) onChange(draftRange);
                setOpen(false);
              }}
            >
              apply
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
});
