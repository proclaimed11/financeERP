/**
 * ==========================================================================================
 *  TREND CHART: two monthly lines (e.g. cash in vs cash out), with a row of figures above them
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link TrendPoint}: one month of income and expenses
 *   2. {@link TrendChart}: shows the figures it is given (or works out six-month totals, profit and margin), then
 *      draws two lines with a soft fill under each (an area chart, e.g. Cash in vs Cash out)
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

/** The soft fill under a line (area chart): its own colour at the top, fading to nothing at the bottom. */
const fade = (color: string) => ({
  opacity: 0.22,
  color: {
    type: 'linear' as const,
    x: 0,
    y: 0,
    x2: 0,
    y2: 1,
    colorStops: [
      { offset: 0, color },
      { offset: 1, color: 'rgba(255, 255, 255, 0)' },
    ],
  },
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

/** The trend card: figures on top, two lines below. */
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
      padding: [4, 8],
      textStyle: { fontSize: 11, lineHeight: 14 },
      valueFormatter: (value) => formatTzs(Number(value)),
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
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
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: data.map((point) => point.income),
        lineStyle: { width: 2, color: surfaceColors.primary },
        itemStyle: { color: surfaceColors.primary },
        areaStyle: fade(surfaceColors.primary),
      },
      {
        name: names.out,
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: data.map((point) => point.expenses),
        lineStyle: { width: 2, color: OUT_COLOR },
        itemStyle: { color: OUT_COLOR },
        areaStyle: fade(OUT_COLOR),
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
