/**
 * ==========================================================================================
 *  TREND CHART: two bars per month (e.g. cash in vs cash out), with a row of figures above them
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link TrendPoint}: one month of income and expenses
 *   2. {@link TrendChart}: shows the figures it is given (or works out six-month totals, profit and margin), then
 *      draws two bars side by side for each month (a grouped bar chart, e.g. Cash in vs Cash out)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import ReactECharts from 'echarts-for-react'
import type { EChartsOption } from 'echarts'
import { ChartCard } from '../chartCard'
import { StatFooter, type FooterStat } from './statFooter'
import { formatTzs } from '../../utils/format'
import { useAppTheme } from '../../theme/themeContext'

// #region Helpers

/** The second line's colour (expenses / cash out). */
const OUT_COLOR = '#f97316'

/** "#3b82f6" mixed with white (share = how much colour stays, 0-1); other colour formats are returned as they are. */
function lighten(color: string, share: number) {
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim())
  if (!hex) return color
  const n = parseInt(hex[1], 16)
  const mix = (c: number) => Math.round(c * share + 255 * (1 - share))
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`
}

/** A bar's fill: its full colour at the top, fading a little lighter towards the base (softer than a flat colour). */
const barFill = (color: string) => ({
  type: 'linear' as const,
  x: 0,
  y: 0,
  x2: 0,
  y2: 1,
  colorStops: [
    { offset: 0, color },
    { offset: 1, color: lighten(color, 0.55) },
  ],
})

/** One month of money in (income) and money out (expenses). */
export type TrendPoint = { month: string; income: number; expenses: number }

/** 1500000 -> "1.5M" */
const compact = (n: number) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)

/** Adds a list of numbers. */
const sum = (list: number[]) => list.reduce((s, n) => s + n, 0)

/** Percent change from the previous value to the current one. */
const pctChange = (current: number, previous: number) =>
  previous === 0 ? 0 : ((current - previous) / previous) * 100

// #endregion

// #region Chart

/** The props of the chart; without stats / title / names it is the Income vs Expenses card. */
type TrendChartProps = {
  data: TrendPoint[]
  title?: string
  subtitle?: string
  /** the two line names, e.g. { in: 'Cash in', out: 'Cash out' } */
  names?: { in: string; out: string }
  /** the figures above the lines; left out = six-month income, expenses, profit and margin */
  stats?: FooterStat[]
  /** the small line under the figures */
  caption?: string
}

/** The trend card: figures on top, two bars per month below. */
export function TrendChart({
  data,
  title = 'Income vs Expenses',
  subtitle = 'Money earned each month compared with money spent',
  names = { in: 'Income', out: 'Expenses' },
  stats,
  caption,
}: TrendChartProps) {
  const { surfaceColors } = useAppTheme()

  const first = data[0]
  const last = data[data.length - 1]
  const prev = data[data.length - 2]

  const totalIncome = sum(data.map((p) => p.income))
  const totalExpenses = sum(data.map((p) => p.expenses))
  const netProfit = totalIncome - totalExpenses
  // share of income kept as profit
  const margin = totalIncome > 0 ? (netProfit / totalIncome) * 100 : 0

  // the same measures for one month, used for the change arrows
  const monthNet = (p: TrendPoint) => p.income - p.expenses
  const monthMargin = (p: TrendPoint) => (p.income > 0 ? (monthNet(p) / p.income) * 100 : 0)

  const footerStats: FooterStat[] =
    last && prev
      ? [
          { label: 'Total Income', value: formatTzs(totalIncome), change: pctChange(last.income, prev.income), upIs: 'good' },
          { label: 'Total Expenses', value: formatTzs(totalExpenses), change: pctChange(last.expenses, prev.expenses), upIs: 'bad' },
          { label: 'Net Profit', value: formatTzs(netProfit), change: pctChange(monthNet(last), monthNet(prev)), upIs: 'good' },
          { label: 'Profit Margin', value: `${margin.toFixed(1)}%`, change: monthMargin(last) - monthMargin(prev), unit: 'pts', upIs: 'good' },
        ]
      : []

  const option: EChartsOption = {
    animationDuration: 350,
    // the app's font (Source Sans 3) for every label, legend and tooltip; ECharts would otherwise use the browser's default
    textStyle: { fontFamily: "'Source Sans 3 Variable', sans-serif" },
    grid: { top: 12, right: 12, bottom: 48, left: 48 },
    legend: {
      bottom: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { fontSize: 12, color: '#495057' },
    },
    tooltip: {
      trigger: 'axis',
      // a soft grey band behind the month under the mouse
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(148, 163, 184, 0.08)' } },
      padding: [4, 8],
      textStyle: { fontSize: 11, lineHeight: 14, fontFamily: "'Source Sans 3 Variable', sans-serif" },
      valueFormatter: (value) => formatTzs(Number(value)),
    },
    xAxis: {
      type: 'category',
      data: data.map((point) => point.month),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { fontSize: 11, color: '#868e96' },
    },
    yAxis: {
      type: 'value',
      min: 0,
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: {
        fontSize: 11,
        color: '#868e96',
        formatter: (value: number) => compact(value),
      },
      splitLine: { lineStyle: { color: '#e9ecef', type: 'dashed' } },
    },
    series: [
      {
        name: names.in,
        type: 'bar',
        data: data.map((point) => point.income),
        barMaxWidth: 34,
        // a small gap between the two bars of a month, a wider one between months
        barGap: '20%',
        barCategoryGap: '24%',
        // rounded tops, square bottoms
        itemStyle: { color: barFill(surfaceColors.primary), borderRadius: [4, 4, 0, 0] },
        // the hovered bar shows its full colour
        emphasis: { itemStyle: { color: surfaceColors.primary } },
      },
      {
        name: names.out,
        type: 'bar',
        data: data.map((point) => point.expenses),
        barMaxWidth: 34,
        itemStyle: { color: barFill(OUT_COLOR), borderRadius: [4, 4, 0, 0] },
        emphasis: { itemStyle: { color: OUT_COLOR } },
      },
    ],
  }

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      className="lg:col-span-2"
      cardHeight={256}
      footerOnTop
      footer={
        stats ? (
          // figures tagged 'in' / 'out' get a heading in their line's colour, so the row doubles as the legend
          <StatFooter
            stats={stats}
            caption={caption}
            groups={[
              { key: 'in', name: names.in, color: surfaceColors.primary, icon: 'arrow-up' },
              { key: 'out', name: names.out, color: OUT_COLOR, icon: 'arrow-down' },
            ]}
          />
        ) : footerStats.length > 0 ? (
          <StatFooter
            stats={footerStats}
            caption={`Totals for ${first.month} to ${last.month} · arrows compare ${last.month} with ${prev.month}`}
          />
        ) : undefined
      }
    >
      {(height) => (
        <ReactECharts
          option={option}
          notMerge
          style={{ height, width: '100%' }}
          opts={{ renderer: 'canvas' }}
        />
      )}
    </ChartCard>
  )
}

// #endregion
