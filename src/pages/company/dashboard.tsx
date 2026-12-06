/**
 * ==========================================================================================
 *  COMPANY DASHBOARD: the company's finance home page, with the figures and lists each role may see
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link Dashboard}: greets the user (the company name is in the top bar, dashboardHeader.tsx)
 *   2. "Financial overview": a heading line, then three separate {@link SummaryCard} widgets: Business Health
 *      (net profit, cash & bank) | Cash in (revenue, receivables) |
 *      Cash out (expenses, payables, tax & statutory); balances as of today ({@link snapshotFor})
 *   3. Working row: {@link QuickActions} | {@link NoticeboardCard} (two-thirds: TRA deadlines, due dates;
 *      "View all" opens the Noticeboard & Events page)
 *   4. Bottom row: income vs expenses, full width (alerts such as overdue invoices and bills to approve live in the
 *      bell and on the quick-action tiles, so they are not repeated here)
 *   5. without Dashboard -> View the page shows only the welcome line and {@link QuickActions} (full width);
 *      with it, each widget also checks its own area (can('dashboard', 'view', widget));
 *      every number is sample data ({@link SAMPLE_TOTALS}) until the finance APIs exist
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import dayjs from 'dayjs'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { TrendChart } from '../../components/dashboard/trendChart'
import { NoticeboardCard } from '../../components/dashboard/financeCalendar'
import { SummaryCard, type SnapshotTile } from '../../components/dashboard/financeSnapshot'
import { HomeFallback } from '../../components/dashboard/homeFallback'
import { NewMenu, QuickActions } from '../../components/dashboard/quickActions'
import { useAuth } from '../../auth/authContext'
import { useRoles } from './administration/roles/rolesContext'
import {
  SAMPLE_TOTALS,
  SAMPLE_TREND,
  snapshotFor,
} from './financeSample'

// #region Page

/** The company dashboard. */
export function Dashboard() {
  const { user } = useAuth()
  const { can } = useRoles()

  // the dashboard is open to everyone, each widget needs its own permission (set on the Roles page)
  const show = (widget: string) => can('dashboard', 'view', widget)
  // Dashboard -> View itself: without it the page shows only the welcome line and the quick actions
  const canViewDashboard = can('dashboard', 'view')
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
  // cash in: what we earned this month, and what customers still owe us
  const inTiles = visible([
    showProfit && {
      key: 'revenue',
      label: 'Revenue',
      info: 'Everything billed to customers this month, whether they have paid yet or not.',
      amount: t.revenue,
      change: { value: t.revenueChange, label: 'vs last month' },
    },
    showReceivables && {
      key: 'receivables',
      label: 'Receivables',
      info: 'Invoices customers have not paid yet. "Overdue" is the part past its due date.',
      amount: snap.receivables,
      detail: { amount: snap.receivablesOverdue, label: 'overdue', tone: 'risk' as const },
    },
  ])
  // cash out: what we spent this month, what we still owe suppliers, and taxes / contributions owed
  const outTiles = visible([
    showProfit && {
      key: 'expenses',
      label: 'Expenses',
      info: 'The costs of running the business this month, such as salaries, rent, stock and services.',
      amount: t.expenses,
      // neutral: spending more is not always bad (e.g. buying stock to sell), so the change stays grey
      change: { value: t.expensesChange, label: 'vs last month', upIs: 'neutral' as const },
    },
    showPayables && {
      key: 'payables',
      label: 'Payables',
      info: 'Supplier bills the business has not paid yet, and how much of them falls due soon.',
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
      info: 'Taxes and contributions held for TRA and other bodies (e.g. VAT, PAYE, SDL, NSSF): money that is not yours to spend.',
      amount: t.statutoryOwed,
      detail: {
        amount: t.statutoryNextDue,
        label: `due ${(dayjs().date() <= 20 ? dayjs().date(20) : dayjs().add(1, 'month').date(20)).format('D MMM')}`,
        tone: 'attention' as const,
      },
    },
  ])


  // business health: this month's net profit and the cash held right now
  const net = t.revenue - t.expenses
  const loss = net < 0
  const keyTiles = visible([
    showProfit && {
      key: 'profit',
      // a loss reads "Net loss: TZS 3,000,000" in red (the word says it is a loss, so no minus sign)
      label: loss ? 'Net loss' : 'Net profit',
      info: loss
        ? 'Expenses were higher than revenue this month: the business spent more than it earned.'
        : 'Revenue minus expenses this month: what the business earned after paying its costs.',
      amount: Math.abs(net),
      valueTone: loss ? ('bad' as const) : ('good' as const),
      // the headline number of the whole dashboard: the largest amount
      size: 'hero' as const,
      // no percentage against a zero last month (it would be meaningless)
      ...(t.lastMonthProfit !== 0
        ? {
            change: {
              value: ((net - t.lastMonthProfit) / Math.abs(t.lastMonthProfit)) * 100,
              label: 'vs last month',
            },
          }
        : { hint: 'No comparison with last month' }),
    },
    showCash && {
      key: 'cash',
      label: 'Cash & bank',
      info: 'Money available right now in your bank and mobile-money accounts and in cash on hand. "Months of cover" is how long it would pay this month\'s expenses.',
      // the second key figure: one step smaller than Net profit, one step larger than the rest
      size: 'large' as const,
      amount: t.cash,
      // how long the cash would last at this month's spending (cash ÷ monthly expenses), e.g. "2.0 months"
      stat:
        t.expenses > 0
          ? { value: `${(t.cash / t.expenses).toFixed(1)} months`, label: 'of cover' }
          : undefined,
      // shown only when there are no expenses to measure against
      change: t.expenses > 0 ? undefined : { value: t.cashChange, label: 'this month' },
    },
  ])

  const nothing = keyTiles.length === 0 && inTiles.length === 0 && outTiles.length === 0 && !showTrend
  const anyFigures = keyTiles.length + inTiles.length + outTiles.length > 0

  /** The page frame: the title, the welcome line, and "+ New" (it hides itself when the role may create nothing). */
  const frame = (children: React.ReactNode) => (
    <DashboardLayout
      title="Dashboard"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Dashboard' }]}
      subtitle={
        // "Welcome Back", the user's full name, and what the page shows
        <>
          Welcome Back,{' '}
          <span className="text-[15px] font-medium text-[color-mix(in_srgb,var(--app-brand)_78%,black)]">{user?.name}</span>!
          {canViewDashboard ? " Here's how your business is doing today." : ' Here are the things you can do.'}
        </>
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
      {/* a role with no dashboard widgets */}
      {nothing && <HomeFallback />}

      <div className="space-y-4">
        {/* 1. the Financial overview: three separate widgets (no visible heading) */}
        {anyFigures && (
          <section aria-label="Financial overview">
            {/* Business Health | Cash in | Cash out: side by side on wide screens, one under another on smaller ones */}
            <div className="flex flex-col gap-4 xl:flex-row">
              {/* widths: Business Health 2.5 and Cash out 3.3 (a touch more than their number of figures, Cash in 2), so
                  the larger Net profit amount and Cash out's longer notes ("4,200,000 due this week") fit on one line */}
              {/* icons: a pie chart (the big picture), money coming in (arrow down), money going out (arrow up);
                  each note says what the card holds, and the first one carries the period */}
              <SummaryCard
                title="Business Health"
                icon="chart-pie"
                note={`${dayjs().format('MMMM YYYY')} to date`}
                tone="brand"
                tiles={keyTiles}
                grow={2.5}
              />
              <SummaryCard title="Cash In" icon="banknote-arrow-down" note="Earned, and owed to us" tone="in" tiles={inTiles} />
              <SummaryCard
                title="Cash Out"
                icon="banknote-arrow-up"
                note="Spent, and owed by us"
                tone="out"
                tiles={outTiles}
                grow={3.3}
              />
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
    </>,
  )
}

// #endregion
