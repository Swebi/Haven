// The ledger's lazy chunks, in one place so they can be warmed ahead of use.
import type { ComponentProps } from 'react';
import { lazyWithPreload } from '@/lib/lazy';
import type { Calendar as CalendarComponent } from './ui/calendar';

// echarts is large: the chart chunk loads off the first bundle, behind a same-size skeleton,
// when the overview first renders. (Fetching it at startup made its evaluation compete with
// the first render of the rows: measured slower.)
const chart = lazyWithPreload(() => import('./OverviewChart'));
export const OverviewChart = chart.Component;

// The full tag picker is only needed when someone opens it; warmed when the page is idle.
const sheet = lazyWithPreload(() => import('./TagSheet'));
export const TagSheet = sheet.Component;

/** Fetches the chunks the user can reach next, so opening them never waits. */
export function preloadLedgerChunks(): void {
  void pickerSession.preload();
  void calendar.preload();
  void sheet.preload();
}

// The inline category picker's body (cmdk, the search, the group tree, create). Rows only need
// the cell; the body is warmed when idle, so the first open renders without suspending.
const pickerSession = lazyWithPreload(() => import('./CategoryPickerSession'));
export const PickerSession = pickerSession.Component;

// The range picker's calendar (react-day-picker), only shown inside its popover.
const calendar = lazyWithPreload<ComponentProps<typeof CalendarComponent>>(() =>
  import('./ui/calendar').then((m) => ({ default: m.Calendar })),
);
export const Calendar = calendar.Component;
