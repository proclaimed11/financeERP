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
 *      latest month is at full strength and earlier months are lighter ({@link PAST_OPACITY}); each bar fades from
 *      its colour at the top to a lighter shade at the bottom ({@link fade}), and the bars grow up when the chart loads
 *   3. {@link tooltipHtml}: hovering a month shades its column and shows both amounts plus the Net (in minus out),
 *      green when positive and red when negative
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

/** The second bar's colour (expenses / cash out): a soft coral red. */
export const OUT_COLOR = '#f58b8b'

/** The Cash out icon: a deeper coral than the bars, so a white icon on its gradient tile stays clear. */
export const OUT_ICON = '#ec6a6a'

/** The Cash in arrow: always green, whatever the theme (money coming in is good news). */
export const IN_ARROW = '#22c55e'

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

/** A bar fill that fades from its colour at the top to a lighter shade at the bottom. */
const fade = (top: string, bottom: string) => ({
  type: 'linear' as const,
  x: 0,
  y: 0,
  x2: 0,
  y2: 1,
  colorStops: [
    { offset: 0, color: top },
    { offset: 1, color: bottom },
  ],
})

/** Makes text safe to put inside the hover box's HTML. */
const esc = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)

/** The hover box: the month, both amounts with their colour dot, then the Net in green (up) or red (down). */
function tooltipHtml(point: TrendPoint, names: { in: string; out: string }, colors: { in: string; out: string }) {
  const net = point.income - point.expenses
  const row = (dot: string, label: string, value: string, valueColor = '#1f2430') =>
    `<div style="display:flex;align-items:center;gap:8px;justify-content:space-between;margin-top:4px">` +
    `<span style="display:inline-flex;align-items:center;gap:6px;color:#64748b">${dot}${esc(label)}</span>` +
    `<span style="font-weight:600;color:${valueColor};font-variant-numeric:tabular-nums">${value}</span></div>`
  const dot = (color: string) =>
    `<span style="width:8px;height:8px;border-radius:50%;background:${color};display:inline-block"></span>`
  const netColor = net > 0 ? '#16a34a' : net < 0 ? '#dc2626' : '#64748b'
  const sign = net > 0 ? '+' : net < 0 ? '−' : ''
  return (
    `<div style="min-width:180px">` +
    `<div style="font-weight:600;color:#1f2430;margin-bottom:2px">${esc(point.month)}</div>` +
    row(dot(colors.in), names.in, formatTzs(point.income)) +
    row(dot(colors.out), names.out, formatTzs(point.expenses)) +
    `<div style="border-top:1px solid #f1f3f5;margin-top:6px"></div>` +
    row('', 'Net', `${sign}${formatTzs(Math.abs(net))}`, netColor) +
    `</div>`
  )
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

  // the cash-in colour, a lighter step of the theme colour; the bars fade to a lighter step still at the bottom
  const inColor = lighten(surfaceColors.primary, 0.75)
  const inBottom = lighten(surfaceColors.primary, 0.42)
  const outBottom = lighten(OUT_COLOR, 0.6)
  // one bar per month; earlier months are lighter than the latest one
  const bars = (values: number[]) =>
    values.map((value, i) => ({ value, itemStyle: { opacity: i === values.length - 1 ? 1 : PAST_OPACITY } }))

  const option: EChartsOption = {
    // the bars grow up from the bottom, one month after another
    animationDuration: 700,
    animationEasing: 'cubicOut',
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
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(148, 163, 184, 0.12)' } },
      padding: [8, 12],
      borderWidth: 0,
      extraCssText: 'border-radius:8px;box-shadow:0 6px 20px rgba(15,23,42,0.12);',
      textStyle: { fontSize: 12, lineHeight: 16, fontFamily: CHART_FONT },
      formatter: (params) => {
        const first = Array.isArray(params) ? params[0] : params
        const point = data[first?.dataIndex ?? -1]
        return point ? tooltipHtml(point, names, { in: inColor, out: OUT_COLOR }) : ''
      },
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
        // fades from its colour at the top to a lighter shade at the bottom; rounded tops, square bottoms
        itemStyle: { color: fade(inColor, inBottom), borderRadius: [4, 4, 0, 0] },
        // the hovered month shows at full strength
        emphasis: { itemStyle: { opacity: 1 } },
        animationDelay: (i: number) => i * 60,
      },
      {
        name: names.out,
        type: 'bar',
        data: bars(data.map((point) => point.expenses)),
        barMaxWidth: 24,
        itemStyle: { color: fade(OUT_COLOR, outBottom), borderRadius: [4, 4, 0, 0] },
        emphasis: { itemStyle: { opacity: 1 } },
        animationDelay: (i: number) => i * 60 + 30,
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
              { key: 'out', name: names.out, color: OUT_COLOR, icon: 'arrow-down', iconColor: OUT_ICON },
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
