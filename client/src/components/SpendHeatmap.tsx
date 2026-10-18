import { motion } from 'motion/react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { addDays, formatDayLong, formatDayShort, inRange, type DayRange } from '@/lib/day';
import { formatRupeesShort } from '@/lib/format';
import { fillDays, layout, type HeatDay, type HeatLayout } from '@/lib/heatmap';
import { DURATION, EASE_OUT } from '@/lib/motion';
import type { DaysResponse } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SelectionRing } from './SelectionRing';
import { Skeleton } from './Skeleton';

interface Props {
  /** The selected range; the grid always covers exactly this. */
  range: DayRange;
  /** Per-day "spent" for the range, or null while it loads (a skeleton of the same size). */
  data: DaysResponse | null;
  /** The day the transactions are filtered to, or null. */
  selectedDay: string | null;
  /** Click a day to filter the transactions to it; click it again to clear. */
  onSelectDay: (day: string) => void;
}

const WEEKDAYS = ['m', 't', 'w', 't', 'f', 's', 's'];
/** The weeks layout labels every other row, like GitHub. */
const WEEK_ROW_LABELS = ['m', '', 'w', '', 'f', '', ''];

/** Focus sits 3px out, clear of the selection stroke 1-2px out. */
const CELL_FOCUS =
  'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ring';

function tooltipText(day: HeatDay): string {
  return `${formatDayShort(day.date)} · ${day.spent === null ? 'no payments' : formatRupeesShort(day.spent)}`;
}

function ariaLabel(day: HeatDay): string {
  const amount = day.spent === null ? 'no payments' : formatRupeesShort(day.spent);
  return `${formatDayLong(day.date)}, ${amount}${day.hasUntagged ? ', some untagged' : ''}`;
}

/**
 * Spent per day for the selected range, under the spent hero. No numbers on the front: the
 * amount lives in the hover and focus tooltip. Levels are quantiles of the range's non-zero
 * days (lib/heatmap.ts), so the days always add up to the hero above and one huge purchase
 * never flattens the rest.
 */
export function SpendHeatmap({ range, data, selectedDay, onSelectDay }: Props) {
  const reduced = useReducedMotion();
  const ready = data !== null && data.from === range.from && data.to === range.to;
  const days = fillDays(range, ready ? data.days : []);
  const grid = layout(days);

  // Cells fade in once, on the first load. Later ranges and refetches appear at once.
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(() => {
      setIntro(false);
    }, 900);
    return () => {
      clearTimeout(id);
    };
  }, [ready]);

  // Roving tabindex: one cell in the tab order (the selected day, else the last focused one,
  // else the range's last day); arrow keys move it.
  const [focusDay, setFocusDay] = useState<string | null>(null);
  const tabDay =
    (selectedDay && inRange(selectedDay, range) ? selectedDay : null) ??
    (focusDay && inRange(focusDay, range) ? focusDay : null) ??
    range.to;
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  // One tooltip for the whole grid, placed over the hovered or focused cell.
  const frame = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ day: HeatDay; x: number; y: number } | null>(null);
  function showTip(day: HeatDay, el: HTMLElement) {
    const box = frame.current?.getBoundingClientRect();
    const cell = el.getBoundingClientRect();
    if (!box) return;
    setTip({ day, x: cell.left + cell.width / 2 - box.left, y: cell.top - box.top });
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const current = (e.target as HTMLElement).dataset.day;
    if (!current) return;
    const across = grid.kind === 'month' ? 1 : 7;
    const down = grid.kind === 'month' ? 7 : 1;
    const steps: Record<string, number> = {
      ArrowLeft: -across,
      ArrowRight: across,
      ArrowUp: -down,
      ArrowDown: down,
    };
    let next: string | null = null;
    if (e.key in steps) next = addDays(current, steps[e.key] ?? 0);
    else if (e.key === 'Home') next = range.from;
    else if (e.key === 'End') next = range.to;
    if (next === null) return;
    e.preventDefault();
    if (next < range.from) next = range.from;
    if (next > range.to) next = range.to;
    setFocusDay(next);
    buttons.current.get(next)?.focus();
  }

  const cell = (day: HeatDay | null, index: number, small: boolean) => {
    if (day === null) return <span key={`pad-${String(index)}`} aria-hidden="true" />;
    const radius = small ? 'rounded-[3px]' : 'rounded-md';
    if (!ready) {
      return (
        <span key={day.date} className="relative aspect-square">
          <Skeleton className={cn('absolute inset-0', radius)} index={index % 7} />
        </span>
      );
    }
    const selected = day.date === selectedDay;
    return (
      <span key={day.date} className="relative aspect-square">
        <motion.button
          ref={(el) => {
            if (el) buttons.current.set(day.date, el);
            else buttons.current.delete(day.date);
          }}
          type="button"
          data-day={day.date}
          tabIndex={day.date === tabDay ? 0 : -1}
          aria-pressed={selected}
          aria-label={ariaLabel(day)}
          onClick={() => {
            onSelectDay(day.date);
          }}
          onFocus={(e) => {
            setFocusDay(day.date);
            showTip(day, e.currentTarget);
          }}
          onBlur={() => {
            setTip(null);
          }}
          onPointerEnter={(e) => {
            showTip(day, e.currentTarget);
          }}
          onPointerLeave={() => {
            setTip(null);
          }}
          className={cn(
            'absolute inset-0 cursor-pointer transition-opacity duration-120 hover:opacity-80',
            radius,
            CELL_FOCUS,
            day.level === 0 && 'border-hairline border',
          )}
          style={day.level > 0 ? { background: `var(--heat-${String(day.level)})` } : undefined}
          initial={intro && !reduced ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{
            duration: DURATION.base,
            ease: EASE_OUT,
            delay: Math.min(index * 0.006, 0.4),
          }}
        >
          {/* Untagged is a quiet state: a 3px neutral dot, never the accent. */}
          {day.hasUntagged && (
            <span
              aria-hidden="true"
              className={cn(
                'absolute top-[3px] right-[3px] size-[3px] rounded-full',
                day.level >= 3 ? 'bg-background' : 'bg-muted-foreground',
              )}
            />
          )}
        </motion.button>
        {/* Selection: a sage stroke drawn just outside the cell (the account selection's
            animation), so it reads on the darkest sage too. */}
        <span className="pointer-events-none absolute -inset-[2px]">
          <SelectionRing show={selected} radius={small ? '4.5' : '7.5'} />
        </span>
      </span>
    );
  };

  return (
    <div ref={frame} className="relative">
      <div role="group" aria-label="spending per day" aria-busy={!ready} onKeyDown={onKeyDown}>
        {grid.kind === 'month' ? (
          <MonthGrid grid={grid} cell={cell} />
        ) : (
          <WeeksGrid grid={grid} cell={cell} range={range} />
        )}
      </div>
      {tip && (
        <div
          role="tooltip"
          className="bg-popover text-popover-foreground border-hairline pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border px-2 py-1 font-mono text-[11px] whitespace-nowrap tabular-nums"
          style={{ left: tip.x, top: tip.y - 6 }}
        >
          {tooltipText(tip.day)}
        </div>
      )}
    </div>
  );
}

type CellRenderer = (day: HeatDay | null, index: number, small: boolean) => React.ReactNode;

/** Up to 62 days: Monday-first weeks as rows, square cells filling the column. */
function MonthGrid({ grid, cell }: { grid: HeatLayout; cell: CellRenderer }) {
  return (
    <div className="grid grid-cols-[1.75rem_repeat(7,minmax(0,1fr))] gap-1">
      <span aria-hidden="true" />
      {WEEKDAYS.map((d, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="text-muted-foreground pb-0.5 text-center font-mono text-[10px]"
        >
          {d}
        </span>
      ))}
      {grid.lines.map((week, row) => [
        <span
          key={`label-${String(row)}`}
          aria-hidden="true"
          className="text-muted-foreground pt-0.5 font-mono text-[10px]"
        >
          {grid.labels[row]}
        </span>,
        ...week.map((day, col) => cell(day, row * 7 + col, false)),
      ])}
    </div>
  );
}

/** Longer ranges: the GitHub layout, weeks as columns, scrolling sideways when it overflows. */
function WeeksGrid({
  grid,
  cell,
  range,
}: {
  grid: HeatLayout;
  cell: CellRenderer;
  range: DayRange;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  // Open on the newest weeks, like GitHub.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [range.from, range.to]);

  return (
    <div ref={scroller} className="overflow-x-auto pt-1 pb-2">
      <div
        className="grid w-max gap-[3px]"
        style={{
          gridTemplateColumns: `1rem repeat(${String(grid.lines.length)}, minmax(11px, 22px))`,
          gridTemplateRows: 'auto repeat(7, auto)',
          minWidth: '100%',
        }}
      >
        <span aria-hidden="true" className="bg-background sticky left-0" />
        {grid.labels.map((label, col) => (
          <span
            key={`month-${String(col)}`}
            aria-hidden="true"
            className="text-muted-foreground h-4 overflow-visible font-mono text-[10px] leading-none whitespace-nowrap"
            style={{ gridColumn: col + 2, gridRow: 1 }}
          >
            {label}
          </span>
        ))}
        {WEEK_ROW_LABELS.map((label, row) => (
          <span
            key={`weekday-${String(row)}`}
            aria-hidden="true"
            className="text-muted-foreground bg-background sticky left-0 flex items-center font-mono text-[10px] leading-none"
            style={{ gridColumn: 1, gridRow: row + 2 }}
          >
            {label}
          </span>
        ))}
        {grid.lines.map((week, col) =>
          week.map((day, row) => (
            <span
              key={day?.date ?? `pad-${String(col)}-${String(row)}`}
              className="grid"
              style={{ gridColumn: col + 2, gridRow: row + 2 }}
            >
              {cell(day, col * 7 + row, true)}
            </span>
          )),
        )}
      </div>
    </div>
  );
}
