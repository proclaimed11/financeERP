/**
 * ==========================================================================================
 *  FINANCE OVERVIEW: the company's finance home page (route "/"), with the figures and lists each role may see
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link Dashboard}: titled "Accounting Dashboard" for everyone (more overviews, e.g. projects or inventory, will
 *      follow). Someone who has Company or Branch Dashboard is greeted there; everyone else gets "Hi, <full name>" in the line under
 *      the title (the company name is in the top bar, dashboardHeader.tsx)
 *   2. Top row: {@link StatWidget} Net Profit, Cash & Bank, Total Cash In and Total Cash Out (the chart's six months),
 *      all the same width; then {@link QuickActions} (about 32%) beside {@link TrendChart} "Cash Flow" (about 68%),
 *      with revenue, receivables, expenses, payables and tax above the two areas
 *   3. Below, same widths: {@link OverdueCustomers} (who owes money past the due date, Receivables roles only) and
 *      {@link NoticeboardCard} (TRA deadlines, due dates; full width when the overdue card is hidden)
 *   4. without Dashboard -> View the page shows only the welcome line and {@link QuickActions} (full width);
 *      with it, each widget also checks its own area (can('dashboard', 'view', widget));
 *      every number is sample data ({@link SAMPLE_TREND}) until the finance APIs exist
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import dayjs from 'dayjs'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { IN_ARROW, OUT_ICON, TrendChart } from '../../components/dashboard/trendChart'
import { NoticeboardCard } from '../../components/dashboard/financeCalendar'
import { OverdueCustomers } from '../../components/dashboard/overdueCustomers'
import type { FooterStat } from '../../components/dashboard/statFooter'
import { HomeFallback } from '../../components/dashboard/homeFallback'
import { NewMenu, QuickActions } from '../../components/dashboard/quickActions'
import { useAuth } from '../../auth/authContext'
import { useRoles } from './administration/roles/rolesContext'
import { StatWidget } from '../../components/statsWidgets'
import { formatTzs } from '../../utils/format'
import { SAMPLE_TOTALS, SAMPLE_TREND } from './financeSample'

// #region Page

/** Wide screens: one column per key-figure card, so they always share the row equally. */
const STAT_COLS: Record<number, string> = { 1: 'xl:grid-cols-1', 2: 'xl:grid-cols-2', 3: 'xl:grid-cols-3', 4: 'xl:grid-cols-4' }

/** The company dashboard. */
export function Dashboard() {
  const { user } = useAuth()
  const { can } = useRoles()

  // the dashboard is open to everyone, each widget needs its own permission (set on the Roles page)
  const show = (widget: string) => can('dashboard', 'view', widget)
  // Dashboard -> View itself: without it the page shows only the welcome line and the quick actions
  const canViewDashboard = can('dashboard', 'view')
  // whoever has Company Dashboard or Branch Dashboard is greeted there, so this page is titled plainly
  const greetedElsewhere = can('administration', 'view', 'company-overview') || can('administration', 'view', 'branch-overview')
  const showTrend = show('trend')
  const showProfit = show('profit')
  const showCash = show('cash')
  const showReceivables = show('receivables')
  const showPayables = show('payables')

  // the two headline figures beside the chart: this month's net profit and the cash held right now (sample data)
  const t = SAMPLE_TOTALS
  const net = t.revenue - t.expenses
  const profitChange = t.lastMonthProfit !== 0 ? ((net - t.lastMonthProfit) / Math.abs(t.lastMonthProfit)) * 100 : undefined
  // how long the cash would pay this month's expenses, e.g. "2.0 months cover" (short, so it fits the small card)
  const monthsOfCover = t.expenses > 0 ? `${(t.cash / t.expenses).toFixed(1)} months cover` : undefined
  const sideStats = showProfit || showCash
  // the chart's six months added up: everything that came in and everything that went out (sample data)
  const totalIn = SAMPLE_TREND.reduce((sum, p) => sum + p.income, 0)
  const totalOut = SAMPLE_TREND.reduce((sum, p) => sum + p.expenses, 0)
  const sixMonths = `${SAMPLE_TREND[0].month} – ${SAMPLE_TREND[SAMPLE_TREND.length - 1].month}`
  // how many key-figure cards this role sees (Total Cash In and Out come with the chart)
  const statCount = [showProfit, showCash, showTrend, showTrend].filter(Boolean).length

  /** 6350000 -> "6.35M", for the short notes */
  const short = (n: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n)
  // the next statutory deadline: the 20th of this month, or of next month once it has passed
  const nextDeadline = (dayjs().date() <= 20 ? dayjs().date(20) : dayjs().add(1, 'month').date(20)).format('D MMM')

  // the figures above the chart, each only when the role may see its area. Cash in: what was received this month,
  // then what customers still owe (To collect). Cash out: what was paid, then what is still owed (Bills, Tax)
  const cashStats: FooterStat[] = [
    ...(showProfit
      ? [{ group: 'in', label: 'Received', value: formatTzs(t.revenue), change: t.revenueChange, vs: 'vs last month', upIs: 'good' as const }]
      : []),
    ...(showReceivables
      ? [{ group: 'in', label: 'To collect', value: formatTzs(t.receivables), note: { text: `${short(t.receivablesOverdue)} overdue`, tone: 'risk' as const } }]
      : []),
    ...(showProfit
      ? [{ group: 'out', label: 'Paid', value: formatTzs(t.expenses), change: t.expensesChange, vs: 'vs last month', upIs: 'neutral' as const }]
      : []),
    ...(showPayables
      ? [
          { group: 'out', label: 'Bills to pay', value: formatTzs(t.payables), note: { text: `${short(t.billsDueThisWeek)} due this week`, tone: 'attention' as const } },
          { group: 'out', label: 'Tax to pay', value: formatTzs(t.statutoryOwed), note: { text: `${short(t.statutoryNextDue)} due ${nextDeadline}`, tone: 'attention' as const } },
        ]
      : []),
  ]

  /** The page frame: the title, the greeting line, and "+ New" (it hides itself when the role may create nothing). */
  const frame = (children: React.ReactNode) => (
    <DashboardLayout
      title="Accounting Dashboard"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Accounting Dashboard' }]}
      subtitle={
        // whoever has Company or Branch Dashboard is greeted there; everyone else here: "Hi, Jane Doe. ..." (name in the theme colour)
        greetedElsewhere ? (
          'How your money is moving this month'
        ) : (
          <>
            Hi{user?.name ? <>, <span className="font-semibold text-brand">{user.name}</span></> : ''}.{' '}
            {canViewDashboard ? "Here's how your business is doing today." : 'Here are the things you can do.'}
          </>
        )
      }
      actions={<NewMenu />}
    >
      {children}
    </DashboardLayout>
  )

  // without Dashboard -> View: only the welcome line and the quick actions the role may use (or the page list when
  // there are none)
  if (!canViewDashboard) return frame(<QuickActions standalone fallback={<HomeFallback />} />)

  return frame(
    <>
      {/* a role that may see neither the chart nor any quick action gets the list of pages it can open */}
      {!showTrend && !sideStats && <HomeFallback />}

      <div className="space-y-4">
        {/* 1. the key figures in one row, every card the same width: Net Profit, Cash & Bank, Total Cash In, Total
            Cash Out (each only when the role may see its area). Two per row on small screens, one on phones */}
        {statCount > 0 && (
          <div className={`grid gap-4 sm:grid-cols-2 ${STAT_COLS[statCount]}`}>
            {showProfit && (
              <StatWidget
                label={net < 0 ? 'Net Loss' : 'Net Profit'}
                value={formatTzs(Math.abs(net))}
                icon="chart-pie"
                color={net < 0 ? '#ef4444' : '#10b981'}
                valueColor={net < 0 ? '#dc2626' : undefined}
                change={profitChange}
                changeLabel="vs last month"
              />
            )}
            {showCash && (
              <StatWidget
                label="Cash & Bank"
                value={formatTzs(t.cash)}
                icon="landmark"
                color="#6366f1"
                valueColor="#475569"
                hint={monthsOfCover}
              />
            )}
            {showTrend && (
              <StatWidget
                label="Total Cash In"
                value={formatTzs(totalIn)}
                icon="banknote-arrow-down"
                // always green, whatever the theme (money coming in is good news)
                color={IN_ARROW}
                hint={sixMonths}
              />
            )}
            {showTrend && (
              <StatWidget
                label="Total Cash Out"
                value={formatTzs(totalOut)}
                icon="banknote-arrow-up"
                color={OUT_ICON}
                hint={sixMonths}
              />
            )}
          </div>
        )}

        {/* 2. Quick Actions (about 32%, filling the height) beside the Cash Flow chart (about 68%); on smaller
            screens they sit one under another */}
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,2.15fr)]">
          <div className="flex flex-col">
            {/* takes the full height of the row, so it ends level with the chart */}
            <QuickActions fillColumn={showTrend} />
          </div>
          {showTrend && (
            <div className="min-w-0">
              <TrendChart
                data={SAMPLE_TREND}
                title="Cash Flow"
                subtitle="Money coming in each month compared with money going out"
                names={{ in: 'Cash in', out: 'Cash out' }}
                stats={cashStats}
                caption="This month so far"
              />
            </div>
          )}
        </div>

        {/* 2. the overdue customers (left, under Quick Actions) beside the upcoming deadlines (right, under the chart),
            same widths as the row above; without Receivables the noticeboard takes the full width */}
        <div className={`grid gap-4 ${showReceivables ? 'xl:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)]' : ''}`}>
          {showReceivables && <OverdueCustomers />}
          <NoticeboardCard />
        </div>
      </div>
    </>,
  )
}

// #endregion
