import {
  endOfMonth,
  endOfYear,
  startOfMonth,
  startOfYear,
  subDays,
  subMonths,
  subYears,
} from 'date-fns';
import {
  endOfMonthDay,
  formatDayShort,
  fromLocalDate,
  isDay,
  monthAbbr,
  toLocalDate,
  type DayRange,
} from './day';

// The ONE selected range: its presets, its label and how the URL maps onto it. Ledger reads
// it through `resolveRange`; every section gets the resolved `DayRange` and does no date logic.

export type PresetId =
  | 'today'
  | 'yesterday'
  | 'last-7'
  | 'last-30'
  | 'month-to-date'
  | 'last-month'
  | 'last-3-months'
  | 'year-to-date'
  | 'last-year'
  | 'all-time';

export interface Preset {
  id: PresetId;
  label: string;
  range: DayRange;
}

const span = (from: Date, to: Date): DayRange => ({
  from: fromLocalDate(from),
  to: fromLocalDate(to),
});

/** The preset list, computed for `today` (IST). "all time" starts at the first payment. */
export function presets(today: string, firstDate: string | null): Preset[] {
  const t = toLocalDate(today);
  const lastMonth = subMonths(t, 1);
  const lastYear = subYears(t, 1);
  return [
    { id: 'today', label: 'today', range: span(t, t) },
    { id: 'yesterday', label: 'yesterday', range: span(subDays(t, 1), subDays(t, 1)) },
    { id: 'last-7', label: 'last 7 days', range: span(subDays(t, 6), t) },
    { id: 'last-30', label: 'last 30 days', range: span(subDays(t, 29), t) },
    { id: 'month-to-date', label: 'month to date', range: span(startOfMonth(t), t) },
    {
      id: 'last-month',
      label: 'last month',
      range: span(startOfMonth(lastMonth), endOfMonth(lastMonth)),
    },
    // This month and the two before it, like the overview's calendar months.
    { id: 'last-3-months', label: 'last 3 months', range: span(startOfMonth(subMonths(t, 2)), t) },
    { id: 'year-to-date', label: 'year to date', range: span(startOfYear(t), t) },
    {
      id: 'last-year',
      label: 'last year',
      range: span(startOfYear(lastYear), endOfYear(lastYear)),
    },
    {
      id: 'all-time',
      label: 'all time',
      range: { from: firstDate && firstDate < today ? firstDate : today, to: today },
    },
  ];
}

export function sameRange(a: DayRange, b: DayRange): boolean {
  return a.from === b.from && a.to === b.to;
}

/** A calendar month, with `to` clamped to today (so this month means month to date). */
export function monthRange(month: string, today: string): DayRange {
  const from = `${month}-01`;
  const end = endOfMonthDay(from);
  return { from, to: end > today ? today : end };
}

/** Exactly one calendar month (this month counts up to today). */
export function isMonthRange(r: DayRange, today: string): boolean {
  return r.from.endsWith('-01') && sameRange(r, monthRange(r.from.slice(0, 7), today));
}

function isAllTime(r: DayRange, today: string, firstDate: string | null): boolean {
  // Exactly the "all time" preset, so the label and the highlighted preset agree.
  return firstDate !== null && r.from === firstDate && r.to === today;
}

/**
 * The trigger's label: "oct 2026" for exactly one calendar month (this month counts up to
 * today), "14 oct" for one day, "all time" for the full history, else "1 sep – 18 oct".
 */
export function rangeLabel(r: DayRange, today: string, firstDate: string | null): string {
  if (isAllTime(r, today, firstDate)) return 'all time';
  if (isMonthRange(r, today)) {
    return `${monthAbbr(r.from)} ${r.from.slice(0, 4)}`;
  }
  if (r.from === r.to) return formatDayShort(r.from, today);
  // Each end carries its year when it is not this year.
  return `${formatDayShort(r.from, today)} – ${formatDayShort(r.to, today)}`;
}

/** The range in a sentence: "in oct 2026", "on 14 oct", "from 1 sep to 18 oct", "yet". */
export function rangePhrase(r: DayRange, today: string, firstDate: string | null): string {
  const label = rangeLabel(r, today, firstDate);
  if (label === 'all time') return 'yet';
  if (r.from === r.to) return `on ${label}`;
  return label.includes('–') ? `from ${label.replace(' – ', ' to ')}` : `in ${label}`;
}

/**
 * The default: what the month picker used to default to. This month, or the newest month with
 * payments if this one has none yet.
 */
export function defaultRange(today: string, monthsWithData: string[]): DayRange {
  const current = today.slice(0, 7);
  const month = monthsWithData.includes(current) ? current : (monthsWithData[0] ?? current);
  return monthRange(month, today);
}

/**
 * The range the URL names on its own: valid `?from=&to=` (`to` clamped to today) or a legacy
 * `?month=YYYY-MM`. Null when the page falls back to the default, which needs the months.
 */
export function explicitRange(
  params: URLSearchParams,
  today: string,
): { range: DayRange; fromLegacyMonth: boolean } | null {
  const from = params.get('from');
  const to = params.get('to');
  if (from !== null || to !== null) {
    if (!isDay(from) || !isDay(to) || from > to || from > today) return null;
    return { range: { from, to: to > today ? today : to }, fromLegacyMonth: false };
  }
  const month = params.get('month');
  if (month !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && `${month}-01` <= today) {
    return { range: monthRange(month, today), fromLegacyMonth: true };
  }
  return null;
}

/**
 * `?from=&to=` -> the range. Invalid or reversed params, or a start after today, fall back to
 * the default; `to` is clamped to today. A legacy `?month=YYYY-MM` maps to that month.
 */
export function resolveRange(
  params: URLSearchParams,
  today: string,
  fallback: DayRange,
): { range: DayRange; fromLegacyMonth: boolean } {
  return explicitRange(params, today) ?? { range: fallback, fromLegacyMonth: false };
}

/** The overview's month for a range: its month when it is exactly one, else the month it ends in. */
export function overviewMonthFor(range: DayRange, today: string): string {
  return isMonthRange(range, today) ? range.from.slice(0, 7) : range.to.slice(0, 7);
}
