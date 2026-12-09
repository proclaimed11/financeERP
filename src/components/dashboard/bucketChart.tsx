/**
 * ==========================================================================================
 *  BUCKET CHART: a bar chart of amounts grouped into buckets (e.g. aging: 1-30, 31-60 days)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link Bucket}: one bar (its label, how many items, the amount and its colour)
 *   2. {@link BucketChart}: draws the bars inside a card, with a tooltip and an optional footer
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import type { ReactNode } from 'react'
import ReactECharts from 'echarts-for-react'
import type { EChartsOption } from 'echarts'
import { ChartCard } from '../chartCard'
import { formatTzs } from '../../utils/format'

// #region Chart

/** One bar of the chart. */
export type Bucket = { label: string; count: number; amount: number; color: string }

const compact = (n: number) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return entities[character]
  })

type BucketChartProps = {
  title: string
  subtitle?: string
  buckets: Bucket[]
  /** line shown under the chart, e.g. a total */
  footer?: ReactNode
  /** what one counted thing is called in the tooltip, singular and plural (default loan / loans) */
  unit?: [string, string]
}

/** The bucket bar chart card. */
export function BucketChart({ title, subtitle, buckets, footer, unit = ['loan', 'loans'] }: BucketChartProps) {
  const option: EChartsOption = {
    animationDuration: 350,
    // the app's font (Source Sans 3) for every label, legend and tooltip; ECharts would otherwise use the browser's default
    textStyle: { fontFamily: "'Source Sans 3 Variable', sans-serif" },
    grid: { top: 12, right: 12, bottom: 36, left: 48 },
    tooltip: {
      trigger: 'item',
      formatter: (params) => {
        const point = Array.isArray(params) ? params[0] : params
        if (!point) return ''
        const bucket = buckets[point.dataIndex]
        if (!bucket) return ''
        const label = escapeHtml(bucket.label)
        const loanLabel = escapeHtml(bucket.count === 1 ? unit[0] : unit[1])
        return `<div style="font-weight:600;color:#495057">${label}</div><div style="color:#868e96">${bucket.count} ${loanLabel}</div><div style="color:#343a40">${formatTzs(bucket.amount)}</div>`
      },
      backgroundColor: '#fff',
      borderColor: '#e9ecef',
      borderWidth: 1,
      padding: [8, 12],
      textStyle: { fontSize: 12, fontFamily: "'Source Sans 3 Variable', sans-serif" },
      extraCssText: 'box-shadow: 0 4px 12px rgba(0,0,0,0.12); border-radius: 6px;',
    },
    xAxis: {
      type: 'category',
      data: buckets.map((bucket) => bucket.label),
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
        type: 'bar',
        barMaxWidth: 44,
        data: buckets.map((bucket) => ({
          value: bucket.amount,
          itemStyle: { color: bucket.color, borderRadius: [4, 4, 0, 0] },
        })),
      },
    ],
  }

  return (
    <ChartCard title={title} subtitle={subtitle} footer={footer} cardHeight={224}>
      {(height) => (
        <ReactECharts
          option={option}
          style={{ height, width: '100%' }}
          opts={{ renderer: 'canvas' }}
        />
      )}
    </ChartCard>
  )
}

// #endregion
