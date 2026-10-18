import { addDays, daysBetween, monthAbbr, weekdayMon0, type DayRange } from './day';
import type { SpendDay } from './types';

// The spend heatmap's pure parts: filling empty days, the quantile levels and the grid layout.
// Days come from lib/day.ts (IST); nothing here reads a clock.

/** Up to this many days the heatmap is a month-style grid; longer ranges use weeks as columns. */
export const MONTH_GRID_MAX_DAYS = 62;

export interface HeatDay {
  date: string;
  /** "Spent" for the day (the summary's definition), or null when the day had no payment. */
  spent: string | null;
  hasUntagged: boolean;
  /** 0 (nothing spent) to 4. */
  level: 0 | 1 | 2 | 3 | 4;
}

/** A grid slot: a day of the range, or padding outside it (renders as nothing). */
export type Slot = HeatDay | null;

/** Display only, like the summary's bar ratio: ranking needs an order, not exact money. */
const value = (amount: string) => Number(amount);

/**
 * Levels 1-4 are quartiles of the range's non-zero days, by rank, never linear: one huge
 * purchase lands in level 4 and every other day keeps its place in the order. Ties share a
 * level. A single non-zero day is level 4.
 */
function levelsFor(values: number[]): (v: number) => HeatDay['level'] {
  const sorted = values.filter((v) => v > 0).sort((a, b) => a - b);
  const n = sorted.length;
  return (v) => {
    if (v <= 0 || n === 0) return 0;
    if (n === 1) return 4;
    // How many non-zero days spent strictly less: 0 for the smallest, n - 1 for the largest.
    let below = 0;
    while (below < n && (sorted[below] ?? 0) < v) below += 1;
    const p = below / (n - 1);
    return (1 + Math.min(3, Math.floor(p * 4))) as HeatDay['level'];
  };
}

/** Every day of the range, oldest first, with empty days filled in. */
export function fillDays(range: DayRange, days: SpendDay[]): HeatDay[] {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const level = levelsFor(days.map((d) => value(d.spent)));
  const count = daysBetween(range.from, range.to) + 1;
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(range.from, i);
    const d = byDate.get(date);
    return {
      date,
      spent: d?.spent ?? null,
      hasUntagged: d?.hasUntagged ?? false,
      level: d ? level(value(d.spent)) : 0,
    };
  });
}

export interface HeatLayout {
  kind: 'month' | 'weeks';
  /** Month grid: rows of 7 (Mon to Sun). Weeks: columns of 7 (Mon to Sun). */
  lines: Slot[][];
  /** A month label per line ("oct"), or null. Month grid: per row; weeks: per column. */
  labels: (string | null)[];
}

/**
 * Lays the days out Monday-first. Up to 62 days: one row per week. Longer: one column per
 * week (the GitHub layout). Slots before `from` and after `to` are null.
 */
export function layout(days: HeatDay[]): HeatLayout {
  const first = days[0];
  const last = days.at(-1);
  if (!first || !last) return { kind: 'month', lines: [], labels: [] };
  const kind = days.length <= MONTH_GRID_MAX_DAYS ? 'month' : 'weeks';
  const lead = weekdayMon0(first.date);
  const slots: Slot[] = [
    ...Array<null>(lead).fill(null),
    ...days,
    ...Array<null>(6 - weekdayMon0(last.date)).fill(null),
  ];
  const lines: Slot[][] = [];
  for (let i = 0; i < slots.length; i += 7) lines.push(slots.slice(i, i + 7));

  // A label where a month starts, plus the first line's month.
  const labels = lines.map((line, i) => {
    const start = line.find((d) => d !== null && (i === 0 || d.date.endsWith('-01')));
    return start ? monthAbbr(start.date) : null;
  });
  // Weeks are narrow: drop the first label when the next month starts right after it.
  if (kind === 'weeks' && labels[0] && (labels[1] ?? labels[2])) labels[0] = null;
  return { kind, lines, labels };
}
