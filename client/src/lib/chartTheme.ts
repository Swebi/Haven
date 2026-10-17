import type { ChartConfig } from '@/components/evilcharts/charts/echarts-bar-chart';

/*
 * The ONE place chart colours are decided. The values themselves are the palette tokens in
 * index.css (`--chart-in` is the sage accent, `--chart-out` the warm ink, each with its dark
 * value), so there is no second copy of any hex here: the chart resolves these CSS variables
 * at runtime with getComputedStyle and re-resolves them when the theme flips. Grid lines,
 * axis labels and the tooltip use the hairline, muted-ink and popover tokens. One colour per
 * series, solid, no gradients, no glow.
 */
export const OVERVIEW_CHART_CONFIG = {
  incoming: {
    label: 'in',
    colors: { light: ['var(--chart-in)'], dark: ['var(--chart-in)'] },
  },
  outgoing: {
    label: 'out',
    colors: { light: ['var(--chart-out)'], dark: ['var(--chart-out)'] },
  },
} satisfies ChartConfig;

/** Tailwind classes for the matching dots outside the canvas (the month line, the legend). */
export const SERIES_DOT = { incoming: 'bg-chart-in', outgoing: 'bg-chart-out' } as const;
