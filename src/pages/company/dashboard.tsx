/**
 * ==========================================================================================
 *  COMPANY DASHBOARD: the company's finance home page, with the figures and lists each role may see
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link Dashboard}: greets the user (the company name is in the top bar, dashboardHeader.tsx)
 *   2. "Financial overview" card, three columns: {@link ProfitPanel} (net profit, margin, cash) |
 *      Cash in (revenue, receivables) | Cash out (expenses, payables), as {@link FinanceSnapshot} tiles;
 *      balances as of today ({@link snapshotFor})
 *   3. Working row: {@link QuickActions} | {@link NoticeboardCard} (two-thirds: TRA deadlines, due dates;
 *      "View all" opens the Noticeboard & Events page)
 *   4. Bottom row: income vs expenses, full width (alerts such as overdue invoices and bills to approve live in the
 *      bell and on the quick-action tiles, so they are not repeated here)
 *   5. each widget checks its own permission (can('dashboard', 'view', widget));
 *      every number is sample data ({@link SAMPLE_TOTALS}) until the finance APIs exist
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import type { ReactNode } from 'react'
import dayjs from 'dayjs'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { TrendChart } from '../../components/dashboard/trendChart'
import { NoticeboardCard } from '../../components/dashboard/financeCalendar'
import { FinanceSnapshot, type SnapshotTile } from '../../components/dashboard/financeSnapshot'
import { ProfitPanel } from '../../components/dashboard/financePanels'
import { HomeFallback } from '../../components/dashboard/homeFallback'
import { QuickActions } from '../../components/dashboard/quickActions'
import { AppIcon } from '../../components/appIcon'
import { useAuth } from '../../auth/authContext'
import { useRoles } from './administration/roles/rolesContext'
import {
  SAMPLE_TOTALS,
  SAMPLE_TREND,
  snapshotFor,
} from './financeSample'

// #region Helpers

/** Financial overview sides: the profit column takes a third, the cash in / cash out rows the rest. */
const PROFILE_COLS: Record<number, string> = { 2: 'lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]' }

// #endregion

// #region Page

/** The company dashboard. */
export function Dashboard() {
  const { user } = useAuth()
  const { can } = useRoles()

  // the dashboard is open to everyone, each widget needs its own permission (set on the Roles page)
  const show = (widget: string) => can('dashboard', 'view', widget)
  const showCash = show('cash')
  const showReceivables = show('receivables')
  const showPayables = show('payables')
  const showProfit = show('profit')
  const showTrend = show('trend')

  const t = SAMPLE_TOTALS

  // 1. the snapshot strip: this month so far (balances as of today), compared with the same days last month
  const today = dayjs()
  const lastMonth = today.subtract(1, 'month')
  const ymd = (d: dayjs.Dayjs) => d.format('YYYY-MM-DD')
  const snap = snapshotFor(ymd(today.startOf('month')), ymd(today), {
    from: ymd(lastMonth.startOf('month')),
    to: ymd(lastMonth),
  })

  // each figure only when the role may see it
  /** keeps the figures the role may see */
  const visible = (list: (SnapshotTile | false)[]) => list.filter((x): x is SnapshotTile => !!x)
  // cash in: what we earned this month, what customers still owe us, and what they actually paid
  const inTiles = visible([
    showProfit && {
      key: 'revenue',
      label: 'Revenue',
      icon: 'trending-up',
      color: '#3f6ad8',
      amount: t.revenue,
      change: { value: t.revenueChange, label: 'vs last month' },
    },
    showReceivables && {
      key: 'receivables',
      label: 'Receivables',
      icon: 'banknote-arrow-down',
      color: '#3ac47d',
      amount: snap.receivables,
      detail: { amount: snap.receivablesOverdue, label: 'overdue', tone: 'risk' as const },
    },
    // the cash that actually arrived from customers (revenue is what was billed, paid or not)
    showReceivables && {
      key: 'collected',
      label: 'Collected this month',
      icon: 'hand-coins',
      color: '#30b1a8',
      amount: t.collectedThisMonth,
      detail: { amount: t.receivedToday, label: 'received today', tone: 'good' as const },
    },
  ])
  // cash out: what we spent this month, what we still owe suppliers, and taxes / contributions owed
  const outTiles = visible([
    showProfit && {
      key: 'expenses',
      label: 'Expenses',
      icon: 'credit-card',
      color: '#d92550',
      amount: t.expenses,
      change: { value: t.expensesChange, label: 'vs last month', upIs: 'bad' as const },
    },
    showPayables && {
      key: 'payables',
      label: 'Payables',
      icon: 'banknote-arrow-up',
      color: '#f7b924',
      amount: snap.payables,
      detail: {
        amount: snap.billsDue,
        label: snap.endsToday ? 'due this week' : 'unpaid at period end',
        tone: 'attention' as const,
      },
    },
    // money held but legally not ours to spend: taxes and contributions owed, and the part due at the next deadline
    showPayables && {
      key: 'statutory',
      label: 'Tax & statutory due',
      icon: 'scale',
      color: '#794c8a',
      amount: t.statutoryOwed,
      detail: {
        amount: t.statutoryNextDue,
        label: `due by ${(dayjs().date() <= 20 ? dayjs().date(20) : dayjs().add(1, 'month').date(20)).format('D MMM')}`,
        tone: 'attention' as const,
      },
    },
  ])


  // the profit panel shows when the role may see profit or cash (it hides itself otherwise)
  const hasProfitPanel = showProfit || showCash
  // both rows use the same number of slots, so Revenue sits over Expenses and Receivables over Payables
  const rowSlots = Math.max(inTiles.length, outTiles.length)
  const nothing = inTiles.length === 0 && outTiles.length === 0 && !hasProfitPanel && !showTrend

  /** A "Cash in" / "Cash out" row: a small coloured label (green in, red out), then its figures side by side. */
  const flowRow = (label: string, direction: 'in' | 'out', list: SnapshotTile[]) => (
    <>
      {/* the same 24px side margin and 12px top margin as the profit column, so both sides' labels line up */}
      <span
        className={`block px-6 pt-3 text-[11px] font-semibold uppercase tracking-[0.06em] ${
          direction === 'in' ? 'text-emerald-600' : 'text-red-500'
        }`}
      >
        {label}
      </span>
      <FinanceSnapshot tiles={list} slots={rowSlots} className="flex-1" />
    </>
  )
  // the right side of the card: a Cash in row and a Cash out row, only the ones the role may see
  const flowRows = (
    [
      inTiles.length > 0 && { key: 'in', node: flowRow('Cash in', 'in', inTiles) },
      outTiles.length > 0 && { key: 'out', node: flowRow('Cash out', 'out', outTiles) },
    ] as ({ key: string; node: ReactNode } | false)[]
  ).filter((c): c is { key: string; node: ReactNode } => !!c)

  // the Financial overview card's two sides: how we are doing (left) | the cash in / cash out rows (right)
  const profileCols = (
    [
      hasProfitPanel && {
        key: 'profit',
        node: (
          <ProfitPanel
            bare
            className="h-full"
            profit={showProfit ? t : undefined}
            cash={showCash ? { balance: t.cash, change: t.cashChange } : undefined}
          />
        ),
      },
      flowRows.length > 0 && {
        key: 'flows',
        node: (
          <div className="flex flex-1 flex-col">
            {flowRows.map((row, i) => (
              <div key={row.key} className="relative flex flex-1 flex-col">
                {/* a floating line between the Cash in and Cash out rows (it stops short of the sides) */}
                {i > 0 && <span aria-hidden="true" className="absolute inset-x-6 top-0 h-px bg-slate-200/70" />}
                {row.node}
              </div>
            ))}
          </div>
        ),
      },
    ] as ({ key: string; node: ReactNode } | false)[]
  ).filter((c): c is { key: string; node: ReactNode } => !!c)

  return (
    <DashboardLayout
      title="Dashboard"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Dashboard' }]}
      subtitle={
        <>
          Welcome Back{'  '}
          <span className="text-sm font-medium text-[color-mix(in_srgb,var(--app-brand)_78%,black)]">{user?.name}</span>
          !
        </>
      }
    >
      {/* a role with no dashboard widgets */}
      {nothing && <HomeFallback />}

      <div className="space-y-4">
        {/* 1. the Financial overview card: how we are doing, cash in, cash out */}
        {profileCols.length > 0 && (
          // one card for the whole row: header on top, the profit figures on the left, what is owed on the right
          <section
            aria-labelledby="financial-overview"
            className="overflow-hidden rounded-md bg-white shadow-[0_10px_30px_rgba(76,87,125,0.12)]"
          >
            {/* the header strip: plain white like the rest of the card, with normal dark text (no line underneath) */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-6 py-1.5">
              <div className="flex min-w-0 items-center gap-2">
                {/* a pie chart: the whole money picture at a glance, on its own in the theme colour */}
                <AppIcon name="chart-pie" size={17} strokeWidth={1.5} className="shrink-0 text-brand" />
                <h2 id="financial-overview" className="text-[15px] font-semibold text-slate-800">
                  Financial overview
                </h2>
              </div>
              <span className="flex shrink-0 items-center gap-1.5 text-xs text-slate-500">
                <AppIcon name="calendar" size={14} />
                Balance as of
                <span className="font-semibold text-slate-700">{dayjs().format('D MMM YYYY')}</span>
              </span>
            </div>
            {/* how we are doing | a Cash in row over a Cash out row (stacked on small screens) */}
            <div className={`grid ${PROFILE_COLS[profileCols.length] ?? ''}`}>
              {profileCols.map((col, i) => (
                <div key={col.key} className="relative flex min-w-0 flex-col">
                  {/* a floating divider between the profit column and the rows: it stops short of the card's top
                      and bottom edges (a short horizontal line between the stacked blocks on small screens) */}
                  {i > 0 && (
                    <span
                      aria-hidden="true"
                      // z-10: drawn above the white tiles next to it, which would otherwise cover most of it
                      className="pointer-events-none absolute z-10 bg-slate-200 max-lg:inset-x-5 max-lg:top-0 max-lg:h-px lg:inset-y-3 lg:left-0 lg:w-px"
                    />
                  )}
                  {col.node}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 2. the working row: shortcuts (one-third) | upcoming deadlines such as TRA filings and due dates (two-thirds);
            on smaller screens each card takes the full width */}
        <div className="grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
          <QuickActions className="md:col-span-2 xl:col-span-1" />
          <div className="md:col-span-2">
            <NoticeboardCard />
          </div>
        </div>

        {/* 3. background: the six-month trend, full width so its lines are easy to read */}
        {showTrend && <TrendChart data={SAMPLE_TREND} />}
      </div>
    </DashboardLayout>
  )
}

// #endregion
