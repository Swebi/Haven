import { motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { addDays, formatDayLong, formatDayShort, inRange, type DayRange } from '@/lib/day';
import { formatRupeesShort, plural } from '@/lib/format';
import { fillDays, layout, type HeatDay, type HeatLayout, type HeatMetric } from '@/lib/heatmap';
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

/** Square cells that share the column's full width (the weeks layout scrolls below 14px). */
const CELL = 'aspect-square w-full';
const RADIUS = 'rounded-[20%]';
/** The selection stroke's rx, as a share of the cell like the cell's own radius. */
const RING_RADIUS = '22%';
const METRIC_KEY = 'haven-heatmap-metric';

function readMetric(): HeatMetric {
  try {
    return localStorage.getItem(METRIC_KEY) === 'payments' ? 'payments' : 'spent';
  } catch {
    return 'spent';
  }
}

/** Focus sits 3px out, clear of the selection stroke 1-2px out. */
const CELL_FOCUS =
  'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-3 focus-visible:outline-ring';

function figure(day: HeatDay, metric: HeatMetric): string {
  if (day.count === 0) return 'no payments';
  return metric === 'payments' ? plural(day.count, 'payment') : formatRupeesShort(day.spent ?? '0');
}

function tooltipText(day: HeatDay, metric: HeatMetric): string {
  return `${formatDayShort(day.date)} · ${figure(day, metric)}`;
}

function ariaLabel(day: HeatDay, metric: HeatMetric): string {
  return `${formatDayLong(day.date)}, ${figure(day, metric)}${day.hasUntagged ? ', some untagged' : ''}`;
}

/**
 * Spent (or payments) per day for the selected range, under the spent hero. No numbers on the
 * front: the figure lives in the hover and focus tooltip. Levels are quantiles of the range's
 * non-zero days (lib/heatmap.ts), so one huge purchase never flattens the rest. In "spent" the
 * days add up to the hero above; in "payments" to the transactions header's "N payments".
 */
export function SpendHeatmap({ range, data, selectedDay, onSelectDay }: Props) {
  const reduced = useReducedMotion();
  const [metric, setMetricState] = useState<HeatMetric>(readMetric);
  function setMetric(next: HeatMetric) {
    setMetricState(next);
    try {
      localStorage.setItem(METRIC_KEY, next);
    } catch {
      // A per-viewer convenience: without storage the choice lasts until reload.
    }
  }
  const ready = data !== null && data.from === range.from && data.to === range.to;
  const days = fillDays(range, ready ? data.days : [], metric);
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

  const cell = (day: HeatDay | null, index: number) => {
    if (day === null) {
      return <span key={`pad-${String(index)}`} aria-hidden="true" className={CELL} />;
    }
    if (!ready) {
      return (
        <span key={day.date} className={cn('relative', CELL)}>
          <Skeleton className={cn('absolute inset-0', RADIUS)} index={index % 7} />
        </span>
      );
    }
    const selected = day.date === selectedDay;
    return (
      <span key={day.date} className={cn('relative', CELL)}>
        <motion.button
          ref={(el) => {
            if (el) buttons.current.set(day.date, el);
            else buttons.current.delete(day.date);
          }}
          type="button"
          data-day={day.date}
          tabIndex={day.date === tabDay ? 0 : -1}
          aria-pressed={selected}
          aria-label={ariaLabel(day, metric)}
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
            RADIUS,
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
          <SelectionRing show={selected} radius={RING_RADIUS} />
        </span>
      </span>
    );
  };

  return (
    <div ref={frame} className="relative space-y-3">
      <div
        role="group"
        aria-label={metric === 'spent' ? 'spending per day' : 'payments per day'}
        aria-busy={!ready}
        onKeyDown={onKeyDown}
      >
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
          {tooltipText(tip.day, metric)}
        </div>
      )}
      <MetricSwitch metric={metric} onChange={setMetric} />
    </div>
  );
}

type CellRenderer = (day: HeatDay | null, index: number) => React.ReactNode;

/** Up to 62 days: Monday-first weeks as rows. */
function MonthGrid({ grid, cell }: { grid: HeatLayout; cell: CellRenderer }) {
  return (
    <div className="grid w-full grid-cols-[1.75rem_repeat(7,minmax(0,1fr))] gap-1.5">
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
        ...week.map((day, col) => cell(day, row * 7 + col)),
      ])}
    </div>
  );
}

/** Narrowest a cell may get in the weeks layout before it wraps into another band. */
const MIN_CELL = 22;
const WEEK_GAP = 4;
const LABEL_COL = 16;

/**
 * Longer ranges: the GitHub layout (weeks as columns, 7 rows), wrapped into stacked bands so
 * the cells stay big enough to read and never scroll. Every band has the same column count, so
 * all cells share one size.
 */
function WeeksGrid({ grid, cell }: { grid: HeatLayout; cell: CellRenderer; range: DayRange }) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => {
      setWidth(el.clientWidth);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, []);

  const weeks = grid.lines.length;
  const fit = Math.max(
    1,
    Math.floor((width - LABEL_COL) / (MIN_CELL + WEEK_GAP)),
  );
  const bands = width === 0 ? 1 : Math.ceil(weeks / fit);
  const perBand = Math.ceil(weeks / bands);

  return (
    <div ref={frame} className="space-y-3 pt-1">
      {Array.from({ length: bands }, (_, band) => {
        const start = band * perBand;
        return (
          <div
            key={band}
            className="grid w-full gap-1"
            style={{
              gridTemplateColumns: `${String(LABEL_COL)}px repeat(${String(perBand)}, minmax(0, 1fr))`,
              gridTemplateRows: 'auto repeat(7, auto)',
            }}
          >
            <span aria-hidden="true" />
            {Array.from({ length: perBand }, (_, i) => {
              const label = grid.labels[start + i];
              return label ? (
                <span
                  key={`month-${String(i)}`}
                  aria-hidden="true"
                  className="text-muted-foreground h-4 overflow-visible font-mono text-[10px] leading-none whitespace-nowrap"
                  style={{ gridColumn: i + 2, gridRow: 1 }}
                >
                  {label}
                </span>
              ) : null;
            })}
            {WEEK_ROW_LABELS.map((label, row) => (
              <span
                key={`weekday-${String(row)}`}
                aria-hidden="true"
                className="text-muted-foreground flex items-center font-mono text-[10px] leading-none"
                style={{ gridColumn: 1, gridRow: row + 2 }}
              >
                {label}
              </span>
            ))}
            {grid.lines.slice(start, start + perBand).map((week, i) =>
              week.map((day, row) => (
                <span
                  key={day?.date ?? `pad-${String(start + i)}-${String(row)}`}
                  className="grid"
                  style={{ gridColumn: i + 2, gridRow: row + 2 }}
                >
                  {cell(day, (start + i) * 7 + row)}
                </span>
              )),
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * What the cells measure: a small switch under the grid, "spent" off, "payments" on. The labels
 * toggle it too. Neutral ink, not the accent: it changes the view, it is not a filter.
 */
function MetricSwitch({
  metric,
  onChange,
}: {
  metric: HeatMetric;
  onChange: (metric: HeatMetric) => void;
}) {
  const on = metric === 'payments';
  const flip = () => {
    onChange(on ? 'spent' : 'payments');
  };
  return (
    <div className="flex items-center justify-end gap-2 font-mono text-[11px]">
      <span
        aria-hidden="true"
        onClick={flip}
        className={cn(
          'cursor-pointer select-none',
          on ? 'text-muted-foreground' : 'text-foreground',
        )}
      >
        spent
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="show payments per day instead of spending"
        onClick={flip}
        className={cn(
          'border-hairline bg-muted relative h-3.5 w-6 shrink-0 cursor-pointer rounded-full border',
          'focus-visible:outline-ring outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'bg-foreground ease-haven absolute top-1/2 left-[2px] size-2 -translate-y-1/2 rounded-full transition-transform duration-200 motion-reduce:transition-none',
            on && 'translate-x-[10px]',
          )}
        />
      </button>
      <span
        aria-hidden="true"
        onClick={flip}
        className={cn(
          'cursor-pointer select-none',
          on ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        payments
      </span>
    </div>
  );
}
