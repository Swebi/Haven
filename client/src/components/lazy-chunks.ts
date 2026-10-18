// The ledger's lazy chunks, in one place so they can be warmed ahead of use.
import { lazyWithPreload } from '@/lib/lazy';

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
  void sheet.preload();
}
