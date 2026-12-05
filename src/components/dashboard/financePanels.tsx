/**
 * ==========================================================================================
 *  FINANCE PANELS: the dashboard's profit view (this month) inside the Financial overview card
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link ProfitPanel}: net profit for the month (the hero) with its change and margin, then the cash &
 *      bank balance below it in the same style (a balance, so no round icon)
 *   2. {@link MarginNote}: the profit margin as a short note beside the change, against last month
 *      ("34.4% margin (▲ 2.7 pts)")
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { Text } from '@mantine/core'

// #region Shared

/** The card look, when the panel stands on its own (the dashboard uses it bare, inside its own card). */
const CARD = 'rounded-md bg-white shadow-[0_10px_30px_rgba(76,87,125,0.12)]'

/** "▲ 3.8%" in green or "▼ 0.9%" in red (upIs 'bad' flips the colours, e.g. for expenses). */
function Change({ value, label, upIs = 'good' }: { value: number; label: string; upIs?: 'good' | 'bad' }) {
  const up = value >= 0
  const good = up === (upIs === 'good')
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <span className={`font-medium ${good ? 'text-emerald-600' : 'text-red-600'}`}>
        {up ? '▲' : '▼'} {Math.abs(value).toFixed(1)}%
      </span>
      <span className="text-slate-500">{label}</span>
    </span>
  )
}

// #endregion

// #region Profit

/**
 * The profit margin as a short note, judged against the business's own last month (fair for any industry):
 * "34.4% margin (▲ 2.7 pts)", green when the margin grew, red when it shrank.
 */
function MarginNote({ percent, lastMonth }: { percent: number; lastMonth?: number }) {
  // the change in percentage points, e.g. 31.7% -> 34.4% is +2.7 pts
  const diff = lastMonth === undefined ? undefined : percent - lastMonth
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-slate-500">
      <span className="font-semibold text-slate-700">{percent.toFixed(1)}%</span> margin
      {diff !== undefined && (
        <span className={`font-medium ${diff >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
          ({diff >= 0 ? '▲' : '▼'} {Math.abs(diff).toFixed(1)} pts)
        </span>
      )}
    </span>
  )
}

/**
 * How the business is doing: this month's net profit (the hero), its change and margin, and the cash on hand
 * beneath it. Revenue and expenses are shown beside it, in the dashboard's "Cash in" / "Cash out" columns.
 */
export function ProfitPanel({
  profit,
  cash,
  className = '',
  bare = false,
}: {
  /** this month's revenue and expenses; hidden when the role may not see profit */
  profit?: { revenue: number; expenses: number; lastMonthProfit: number; lastMonthRevenue?: number }
  /** cash and bank balance; hidden when the role may not see cash */
  cash?: { balance: number; change: number }
  /** lets the dashboard place it */
  className?: string
  /** no card of its own (it sits inside the dashboard's Financial overview card) */
  bare?: boolean
}) {
  if (!profit && !cash) return null
  const net = profit ? profit.revenue - profit.expenses : 0
  const margin = profit && profit.revenue > 0 ? (net / profit.revenue) * 100 : 0
  // last month's margin, when last month's revenue is known
  const lastMargin =
    profit?.lastMonthRevenue ? (profit.lastMonthProfit / profit.lastMonthRevenue) * 100 : undefined
  const netChange =
    profit && profit.lastMonthProfit !== 0 ? ((net - profit.lastMonthProfit) / Math.abs(profit.lastMonthProfit)) * 100 : 0
  return (
    // two equal halves (profit on top, cash below), so the line between them lines up with the line
    // between the Cash in and Cash out rows beside it, which are also two equal halves
    <section className={`${bare ? '' : CARD} flex flex-col ${className}`}>
      {profit && (
        // one spacing for the whole card: 24px at the sides, 12px at the top (the Cash in / Cash out rows match)
        <div className="flex-1 px-6 pb-3 pt-3">
          <div>
            <Text size="11px" fw={600} tt="uppercase" className="tracking-[0.06em] text-slate-500">
              Net profit · this month
            </Text>
            {/* "TZS" stays grey; only the amount is green (profit) or red (loss), like the tiles beside it */}
            {/* the hero number, the largest on the card (it also fills its half beside the Cash in row) */}
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-base font-semibold text-slate-500">TZS</span>
              <span
                className={`text-[38px] font-bold leading-[2.75rem] tracking-tight ${
                  net > 0 ? 'text-emerald-500' : net < 0 ? 'text-red-500' : 'text-slate-800'
                }`}
              >
                {net.toLocaleString('en-US', { maximumFractionDigits: 0 })}
              </span>
            </div>
            {/* the change and the margin share one line: "▲ 11.9% vs last month · 34.4% margin (Healthy)" */}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <Change value={netChange} label="vs last month" />
              <span aria-hidden="true" className="text-slate-300">·</span>
              <MarginNote percent={margin} lastMonth={lastMargin} />
            </div>
          </div>
        </div>
      )}
      {cash && (
        // where the business stands: the money it holds right now
        // a balance, not a flow: styled like Net profit (small label, big number, no round icon), so the left
        // column reads as "where we stand" while the round icons on the right mean "money moving"
        <div className="relative flex-1 px-6 pb-3 pt-3">
          {/* a floating line between the halves, the same style as the one between the Cash in / Cash out rows */}
          {profit && <span aria-hidden="true" className="absolute inset-x-6 top-0 h-px bg-slate-200/70" />}
          <Text size="11px" fw={600} tt="uppercase" className="tracking-[0.06em] text-slate-500">
            Cash & bank · available now
          </Text>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-base font-semibold text-slate-500">TZS</span>
            {/* weight 650: a touch lighter than bold (700), so Net profit above stays the heaviest number */}
            <span className="text-[32px] font-[650] leading-10 tracking-tight text-slate-800">
              {cash.balance.toLocaleString('en-US', { maximumFractionDigits: 0 })}
            </span>
          </div>
          <div className="mt-1.5">
            <Change value={cash.change} label="this month" />
          </div>
        </div>
      )}
    </section>
  )
}

// #endregion

