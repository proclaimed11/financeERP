/**
 * ==========================================================================================
 *  TREND CHART: two bars per month (e.g. cash in vs cash out), with a row of figures above them
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link TrendPoint}: one month of income and expenses
 *   2. {@link TrendChart}: shows the figures it is given (or works out six-month totals, profit and margin), then
 *      draws two slim solid bars side by side for each month (a grouped bar chart, e.g. Cash in vs Cash out); the
 *      latest month is at full strength and earlier months are lighter ({@link PAST_OPACITY})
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

/** The second bar's colour (expenses / cash out): a muted orange, calmer than a full orange. */
export const OUT_COLOR = '#fb923c'

/** The Cash in arrow: always green, whatever the theme (money coming in is good news). */
const IN_ARROW = '#22c55e'

/** How strong the earlier months' bars are (the latest month is 1), so the eye goes to "now". */
const PAST_OPACITY = 0.55

/** The app's font, so every chart label matches the page. */
const CHART_FONT = "'Inter Variable', sans-serif"

/** "#3b82f6" mixed with white (share = how much colour stays, 0-1); other colour formats are returned as they are. */
function lighten(color: string, share: number) {
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim())
  if (!hex) return color
  const n = parseInt(hex[1], 16)
  const mix = (c: number) => Math.round(c * share + 255 * (1 - share))
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`
}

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

  // the cash-in colour, a touch softer than the full theme colour
  const inColor = lighten(surfaceColors.primary, 0.85)
  // one bar per month; earlier months are lighter than the latest one
  const bars = (values: number[]) =>
    values.map((value, i) => ({ value, itemStyle: { opacity: i === values.length - 1 ? 1 : PAST_OPACITY } }))

  const option: EChartsOption = {
    animationDuration: 350,
    // the app's font for every label, legend and tooltip; ECharts would otherwise use the browser's default
    textStyle: { fontFamily: CHART_FONT },
    grid: { top: 12, right: 12, bottom: 48, left: 48 },
    // the keys under the bars (Cash in / Cash out)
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
      textStyle: { fontSize: 11, lineHeight: 14, fontFamily: CHART_FONT },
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
      splitLine: { lineStyle: { color: '#f1f3f5', type: 'dashed' } },
    },
    series: [
      {
        name: names.in,
        type: 'bar',
        data: bars(data.map((point) => point.income)),
        // slim bars: a small gap between the two bars of a month, a wide one between months
        barMaxWidth: 24,
        barGap: '12%',
        barCategoryGap: '40%',
        // one solid colour, rounded tops, square bottoms
        itemStyle: { color: inColor, borderRadius: [4, 4, 0, 0] },
        // the hovered month shows at full strength
        emphasis: { itemStyle: { opacity: 1 } },
      },
      {
        name: names.out,
        type: 'bar',
        data: bars(data.map((point) => point.expenses)),
        barMaxWidth: 24,
        itemStyle: { color: OUT_COLOR, borderRadius: [4, 4, 0, 0] },
        emphasis: { itemStyle: { opacity: 1 } },
      },
    ],
  }

  return (
    <ChartCard
      title={title}
      // the "what the figures cover" note sits with the subtitle, not alone between the figures and the bars
      subtitle={caption ? `${subtitle} · ${caption}` : subtitle}
      className="lg:col-span-2"
      cardHeight={256}
      // the tinted Cash in / Cash out panels right under the title need no line between them
      headerLine={!stats}
      footerOnTop
      footer={
        stats ? (
          // figures tagged 'in' / 'out' get a heading in their line's colour, so the row doubles as the legend
          <StatFooter
            stats={stats}
            groups={[
              { key: 'in', name: names.in, color: inColor, icon: 'arrow-up', iconColor: IN_ARROW },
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
