import { useMemo } from 'react';
import { EChartsBarChart } from '@/components/evilcharts/charts/echarts-bar-chart';
import { OVERVIEW_CHART_CONFIG } from '@/lib/chartTheme';
import { currentMonth, formatAmount, formatMonthAbbr, formatMonthShort } from '@/lib/format';
import type { CashflowMonth } from '@/lib/types';

interface Props {
  /** Exactly 6 months, oldest first; the last one is the current month. */
  window: CashflowMonth[] | null;
  /** The selected month, or null when it is outside the window (nothing highlighted). */
  highlight: string | null;
  onSelect: (month: string) => void;
}

/** Value axis ticks in compact Indian notation: ₹0, ₹20K, ₹1L, ₹1.2L, ₹1Cr. */
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

/** "-1380.00" -> "−₹1,380.00", "4210.00" -> "+₹4,210.00". Exact strings, no float. */
function signedRupees(amount: string): string {
  const negative = amount.startsWith('-');
  const zero = /^-?0+(\.0+)?$/.test(amount);
  const sign = zero ? '' : negative ? String.fromCharCode(0x2212) : '+';
  return `${sign}₹${formatAmount(amount.replace(/^-/, ''))}`;
}

/**
 * The overview bar chart: in and out per month for the last 6 months. Lazy-loaded so echarts
 * stays out of the first bundle. Bar heights are display floats (like the summary bar ratio);
 * the tooltip's net row prints the exact API string.
 */
export default function OverviewChart({ window, highlight, onSelect }: Props) {
  // Rows keyed by content, so a refetch with the same numbers (every month change, every tag)
  // hands the chart the same data and nothing re-renders inside the canvas.
  const signature = window ? JSON.stringify(window) : '';
  const rows = useMemo(() => {
    const parsed = signature ? (JSON.parse(signature) as CashflowMonth[]) : [];
    return parsed.map((m) => ({
      month: m.month,
      incoming: Number(m.incoming),
      outgoing: Number(m.outgoing),
      net: m.net,
    }));
  }, [signature]);
  const months = useMemo(() => rows.map((r) => r.month), [rows]);

  const highlightIndex = highlight ? months.indexOf(highlight) : -1;
  const handleClick = useMemo(
    () => (index: number) => {
      const m = months[index];
      if (m) onSelect(m);
    },
    [months, onSelect],
  );

  // The vendored chart walks its children on every render; memoized so a parent render
  // (a tag, a count-up frame) never rebuilds the option.
  const children = useMemo(
    () => [
      <EChartsBarChart.Grid key="grid" />,
      <EChartsBarChart.XAxis
        key="x"
        dataKey="month"
        hideDots
        tickFormatter={(value, index) =>
          index === 0 || value.endsWith('-01')
            ? `${formatMonthAbbr(value)}\n${value.slice(0, 4)}`
            : formatMonthAbbr(value)
        }
      />,
      // Scale markers, not figures: the exact values are in the tooltip and the stat row.
      <EChartsBarChart.YAxis
        key="y"
        hideDots
        tickFormatter={(value) => `₹${compact.format(Number(value))}`}
      />,
      <EChartsBarChart.Legend key="legend" variant="circle" align="left" verticalAlign="top" />,
      <EChartsBarChart.Tooltip
        key="tooltip"
        roundness="md"
        // The current month is still in progress (its bars are hatched).
        labelFormatter={(value) =>
          `${formatMonthShort(value).toLowerCase()}${value === currentMonth() ? ' · so far' : ''}`
        }
        valueFormatter={(value) => `₹${formatAmount(value.toFixed(2))}`}
        extraRows={(i) => {
          const row = rows[i];
          return row
            ? `<div class="border-hairline mt-0.5 flex justify-between gap-4 border-t pt-1.5 leading-none"><span class="text-muted-foreground">net</span><span class="text-foreground tabular-nums">${signedRupees(row.net)}</span></div>`
            : '';
        }}
      />,
      <EChartsBarChart.Bar key="in" dataKey="incoming" variant="default" bufferBar />,
      <EChartsBarChart.Bar key="out" dataKey="outgoing" variant="default" bufferBar />,
    ],
    [rows],
  );

  return (
    <EChartsBarChart
      data={rows}
      config={OVERVIEW_CHART_CONFIG}
      xDataKey="month"
      className="text-muted-foreground h-full w-full font-mono"
      barRadius={2}
      // ECharts reads a numeric barGap as a fraction of the bar width (0.15 = 15%), not pixels.
      barGap={0.15}
      barCategoryGap={16}
      animationType="left-to-right"
      isLoading={window === null}
      loadingBars={12}
      highlightIndex={highlightIndex === -1 ? null : highlightIndex}
      onCategoryClick={handleClick}
    >
      {children}
    </EChartsBarChart>
  );
}
