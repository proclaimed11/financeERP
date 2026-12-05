/**
 * ==========================================================================================
 *  FINANCE SAMPLE: made-up finance numbers for the dashboard and the bell, until the real APIs exist
 * ==========================================================================================
 *
 * How it is used, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link SAMPLE_TOTALS}: cash, receivables, payables, revenue and expenses for this month
 *   2. {@link SAMPLE_TREND}: six months of income vs expenses (the trend chart)
 *   3. {@link SAMPLE_OVERDUE_INVOICES} / {@link SAMPLE_BILLS_TO_APPROVE} / {@link SAMPLE_DRAFT_JOURNALS}:
 *      the "needs your attention" lists, the bell and the quick-action counts
 *   4. {@link snapshotFor}: the snapshot strip's figures for any chosen date range
 *   5. {@link SAMPLE_AR_AGING} / {@link SAMPLE_AP_AGING} / {@link SAMPLE_EXPENSES}: the bottom row charts
 *   6. {@link sampleEventsFor}: the dashboard calendar's due dates and deadlines for a month
 *   7. Delete this file when the finance APIs (/api/v1/...) are connected (CLAUDE.md rule 9)
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import dayjs, { type Dayjs } from 'dayjs'

// #region Helpers

/** A date n days from today, as YYYY-MM-DD (negative = in the past). */
const day = (n: number) => dayjs().add(n, 'day').format('YYYY-MM-DD')

/** Whole days from a date until today (positive when the date has passed). */
export const daysSince = (date: string) => dayjs().startOf('day').diff(dayjs(date), 'day')

// #endregion

// #region Totals

/** SAMPLE: the headline numbers for the current month. */
export const SAMPLE_TOTALS = {
  cash: 48_750_000,
  cashChange: 4.2,
  receivables: 21_400_000,
  receivablesOverdue: 6_350_000,
  payables: 13_900_000,
  billsDueThisWeek: 4_200_000,
  revenue: 36_800_000,
  revenueChange: 8.6,
  expenses: 24_150_000,
  expensesChange: 3.1,
  /** net profit last month, to compare with this month */
  lastMonthProfit: 11_300_000,
  /** revenue last month, so this month's profit margin can be compared with last month's */
  lastMonthRevenue: 35_600_000,
  invoicesDueThisWeek: 5_750_000,
  receivedToday: 1_850_000,
  /** cash actually received from customers so far this month (revenue is what was billed) */
  collectedThisMonth: 31_200_000,
  /** owed to TRA, NSSF, NHIF and WCF but not paid yet (PAYE, VAT, WHT, SDL, contributions) */
  statutoryOwed: 9_850_000,
  /** the part of it due at the next deadline (the VAT return on the 20th) */
  statutoryNextDue: 3_400_000,
}

/** SAMPLE: income vs expenses for the last six months. */
export const SAMPLE_TREND = [
  { month: 'Jul', income: 28_400_000, expenses: 21_900_000 },
  { month: 'Aug', income: 31_200_000, expenses: 22_700_000 },
  { month: 'Sep', income: 29_800_000, expenses: 23_400_000 },
  { month: 'Oct', income: 33_100_000, expenses: 22_900_000 },
  { month: 'Nov', income: 33_900_000, expenses: 23_420_000 },
  { month: 'Dec', income: 36_800_000, expenses: 24_150_000 },
]

// #endregion

// #region Snapshot by date range

/** The snapshot strip's figures for a date range (amounts in TZS, changes in % vs the same-length period before). */
export type SnapshotFigures = {
  cash: number
  cashChange: number
  receivables: number
  receivablesOverdue: number
  payables: number
  /** a range ending today: bills due this week; a past range: bills still unpaid at its end */
  billsDue: number
  revenue: number
  revenueChange: number
  expenses: number
  expensesChange: number
  netProfit: number
  profitChange: number
  /** true when the range ends today (so balances are "now") */
  endsToday: boolean
}

/** Rounds to the nearest thousand, so sample amounts look like real ones. */
const round = (n: number) => Math.round(n / 1000) * 1000

/** Percent change from one value to the next (0 when there is nothing to compare). */
const pct = (now: number, before: number) => (before === 0 ? 0 : ((now - before) / Math.abs(before)) * 100)

/** SAMPLE: the raw amounts of one month; the last six months follow the trend chart, older ones are made up. */
function amountsFor(month: Dayjs) {
  const monthsAgo = dayjs().startOf('month').diff(month.startOf('month'), 'month')
  const point = SAMPLE_TREND[SAMPLE_TREND.length - 1 - monthsAgo]
  // a steady "random" factor between 0.88 and 1.12, the same every time for the same month
  const wobble = 1 + ((((month.year() * 12 + month.month()) * 7919) % 25) - 12) / 100
  const t = SAMPLE_TOTALS
  return {
    revenue: point?.income ?? round(t.revenue * 0.8 * wobble),
    expenses: point?.expenses ?? round(t.expenses * 0.85 * wobble),
    cash: monthsAgo === 0 ? t.cash : round(t.cash * (1 - monthsAgo * 0.035) * wobble),
    receivables: monthsAgo === 0 ? t.receivables : round(t.receivables * wobble),
    receivablesOverdue: monthsAgo === 0 ? t.receivablesOverdue : round(t.receivablesOverdue * (2 - wobble)),
    payables: monthsAgo === 0 ? t.payables : round(t.payables * (2 - wobble)),
    billsDue: monthsAgo === 0 ? t.billsDueThisWeek : round(t.billsDueThisWeek * 0.6 * wobble),
  }
}

/** SAMPLE: revenue and expenses earned between two days (whole days, both included), shared out by days per month. */
function flowsBetween(from: Dayjs, to: Dayjs) {
  let revenue = 0
  let expenses = 0
  let cursor = from.startOf('month')
  while (!cursor.isAfter(to, 'month')) {
    const start = cursor.isBefore(from) ? from : cursor
    const end = cursor.endOf('month').isAfter(to) ? to : cursor.endOf('month')
    const share = (end.startOf('day').diff(start.startOf('day'), 'day') + 1) / cursor.daysInMonth()
    const m = amountsFor(cursor)
    revenue += m.revenue * share
    expenses += m.expenses * share
    cursor = cursor.add(1, 'month')
  }
  return { revenue: round(revenue), expenses: round(expenses) }
}

/**
 * SAMPLE: the snapshot strip for a date range (YYYY-MM-DD, both days included), compared with another period
 * (by default the same number of days just before).
 */
export function snapshotFor(fromDate: string, toDate: string, compareWith?: { from: string; to: string }): SnapshotFigures {
  const from = dayjs(fromDate).startOf('day')
  const to = dayjs(toDate).startOf('day')
  const days = to.diff(from, 'day') + 1
  // the period just before, the same number of days, to compare with
  const prevTo = compareWith ? dayjs(compareWith.to).startOf('day') : from.subtract(1, 'day')
  const prevFrom = compareWith ? dayjs(compareWith.from).startOf('day') : prevTo.subtract(days - 1, 'day')

  const flows = flowsBetween(from, to)
  const prevFlows = flowsBetween(prevFrom, prevTo)
  // balances (cash, owed to us, we owe) are "as at" the last day of each period
  const bal = amountsFor(to)
  const prevBal = amountsFor(prevTo)
  const netProfit = flows.revenue - flows.expenses
  return {
    cash: bal.cash,
    cashChange: pct(bal.cash, prevBal.cash),
    receivables: bal.receivables,
    receivablesOverdue: bal.receivablesOverdue,
    payables: bal.payables,
    billsDue: bal.billsDue,
    revenue: flows.revenue,
    revenueChange: pct(flows.revenue, prevFlows.revenue),
    expenses: flows.expenses,
    expensesChange: pct(flows.expenses, prevFlows.expenses),
    netProfit,
    profitChange: pct(netProfit, prevFlows.revenue - prevFlows.expenses),
    endsToday: to.isSame(dayjs(), 'day'),
  }
}

// #endregion

// #region Work lists

/** SAMPLE: customer invoices past their due date. */
export const SAMPLE_OVERDUE_INVOICES = [
  { id: 'inv-1042', number: 'INV-1042', customer: 'Kilimanjaro Traders Ltd', amount: 2_400_000, dueDate: day(-34) },
  { id: 'inv-1051', number: 'INV-1051', customer: 'Mwanza Fresh Foods', amount: 1_750_000, dueDate: day(-12) },
  { id: 'inv-1057', number: 'INV-1057', customer: 'Dodoma Office Supplies', amount: 1_300_000, dueDate: day(-5) },
  { id: 'inv-1060', number: 'INV-1060', customer: 'Arusha Safari Lodge', amount: 900_000, dueDate: day(-2) },
]

/** SAMPLE: supplier bills waiting for approval. */
export const SAMPLE_BILLS_TO_APPROVE = [
  { id: 'bill-311', number: 'BILL-311', supplier: 'TANESCO', amount: 1_150_000, dueDate: day(3), since: day(-4) },
  { id: 'bill-314', number: 'BILL-314', supplier: 'Vodacom Business', amount: 480_000, dueDate: day(6), since: day(-2) },
  { id: 'bill-316', number: 'BILL-316', supplier: 'Coastal Stationers', amount: 2_570_000, dueDate: day(10), since: day(0) },
]

/** SAMPLE: journal entries saved as drafts and not yet posted. */
export const SAMPLE_DRAFT_JOURNALS = [
  { id: 'je-208', number: 'JE-208', memo: 'Monthly depreciation', amount: 1_200_000, created: day(-9) },
  { id: 'je-211', number: 'JE-211', memo: 'Accrued salaries', amount: 7_800_000, created: day(-1) },
]

// #endregion

// #region Charts

/** SAMPLE: what customers owe, by how late it is. */
export const SAMPLE_AR_AGING = [
  { label: 'Current', count: 9, amount: 15_050_000, color: '#22c55e' },
  { label: '1-30 days', count: 3, amount: 3_950_000, color: '#eab308' },
  { label: '31-60 days', count: 1, amount: 2_400_000, color: '#f97316' },
  { label: '61-90 days', count: 0, amount: 0, color: '#ef4444' },
  { label: '90+ days', count: 0, amount: 0, color: '#991b1b' },
]

/** SAMPLE: what we owe suppliers, by how soon it is due. */
export const SAMPLE_AP_AGING = [
  { label: 'Not due', count: 6, amount: 8_150_000, color: '#22c55e' },
  { label: '1-30 days', count: 2, amount: 3_900_000, color: '#eab308' },
  { label: '31-60 days', count: 1, amount: 1_850_000, color: '#f97316' },
  { label: '60+ days', count: 0, amount: 0, color: '#ef4444' },
]

/** SAMPLE: this month's expenses by category (count = number of entries). */
export const SAMPLE_EXPENSES = [
  { label: 'Salaries', count: 1, amount: 12_600_000 },
  { label: 'Rent', count: 1, amount: 3_500_000 },
  { label: 'Utilities', count: 4, amount: 1_630_000 },
  { label: 'Transport', count: 11, amount: 2_240_000 },
  { label: 'Supplies', count: 7, amount: 2_570_000 },
  { label: 'Other', count: 5, amount: 1_610_000 },
]

// #endregion

// #region Calendar

/** What kind of date it is: money coming in, money going out, a tax deadline, or a company task. */
export type EventKind = 'in' | 'out' | 'tax' | 'company'

/** One dated item on the dashboard calendar. */
export type CalendarEvent = {
  id: string
  /** YYYY-MM-DD */
  date: string
  kind: EventKind
  title: string
  sub: string
  /** a few words that fit inside a calendar day box, e.g. "INV-1063" or "VAT return" */
  short: string
  /** amount in TZS, when there is one */
  amount?: number
  /** the page it opens */
  to?: string
}

/** SAMPLE: one-off due dates, counted in days from today (invoices to collect and bills to pay). */
const ONE_OFF_EVENTS: { days: number; kind: EventKind; title: string; sub: string; short: string; amount?: number; to: string }[] = [
  { days: 2, kind: 'in', title: 'Kilimanjaro Traders Ltd', sub: 'INV-1063 due', short: 'INV-1063', amount: 3_200_000, to: '/invoices' },
  { days: 3, kind: 'out', title: 'TANESCO', sub: 'BILL-311 due', short: 'TANESCO', amount: 1_150_000, to: '/bills' },
  { days: 6, kind: 'out', title: 'Vodacom Business', sub: 'BILL-314 due', short: 'Vodacom', amount: 480_000, to: '/bills' },
  { days: 9, kind: 'in', title: 'Mwanza Fresh Foods', sub: 'INV-1066 due', short: 'INV-1066', amount: 2_550_000, to: '/invoices' },
  // a busy day (5 events with INV-1066 above), to show how the calendar handles many events on one day
  { days: 9, kind: 'out', title: 'Jubilee Insurance', sub: 'BILL-318 · premium due', short: 'Insurance', amount: 950_000, to: '/bills' },
  { days: 9, kind: 'in', title: 'Kahama Hardware', sub: 'INV-1068 due', short: 'INV-1068', amount: 1_480_000, to: '/invoices' },
  { days: 9, kind: 'out', title: 'External auditors', sub: 'BILL-319 · audit fee', short: 'Audit fee', amount: 2_200_000, to: '/bills' },
  { days: 9, kind: 'company', title: 'Board meeting', sub: 'Quarterly results review', short: 'Board meeting', to: '/reports' },
  { days: 10, kind: 'out', title: 'Coastal Stationers', sub: 'BILL-316 due', short: 'BILL-316', amount: 2_570_000, to: '/bills' },
  { days: 16, kind: 'in', title: 'Arusha Safari Lodge', sub: 'INV-1070 due', short: 'INV-1070', amount: 4_100_000, to: '/invoices' },
  { days: 24, kind: 'out', title: 'Office rent', sub: 'Landlord · monthly', short: 'Office rent', amount: 3_500_000, to: '/bills' },
  { days: 31, kind: 'in', title: 'Dodoma Office Supplies', sub: 'INV-1074 due', short: 'INV-1074', amount: 1_900_000, to: '/invoices' },
]

/** SAMPLE: every event in the month of the given day (monthly deadlines plus the one-off due dates). */
export function sampleEventsFor(anyDay: Dayjs): CalendarEvent[] {
  const m = anyDay.startOf('month')
  const on = (d: number) => m.date(d).format('YYYY-MM-DD')
  const key = m.format('YYYY-MM')
  // Tanzania (TRA): PAYE & SDL by the 7th, VAT return by the 20th; salaries on the 25th; books closed on the last day
  const monthly: CalendarEvent[] = [
    { id: `${key}-paye`, date: on(7), kind: 'tax', title: 'PAYE & SDL due', sub: 'TRA · last month’s payroll', short: 'PAYE & SDL' },
    { id: `${key}-vat`, date: on(20), kind: 'tax', title: 'VAT return due', sub: 'TRA · last month’s sales and purchases', short: 'VAT return' },
    { id: `${key}-payroll`, date: on(25), kind: 'company', title: 'Salary run', sub: 'Payroll for this month', short: 'Salary run', amount: 12_600_000 },
    { id: `${key}-close`, date: on(m.daysInMonth()), kind: 'company', title: 'Month-end close', sub: 'Reconcile and close the books', short: 'Month-end', to: '/reconciliation' },
  ]
  const oneOff: CalendarEvent[] = ONE_OFF_EVENTS.map((e) => {
    const date = dayjs().add(e.days, 'day')
    return { id: `one-${e.sub}`, date: date.format('YYYY-MM-DD'), kind: e.kind, title: e.title, sub: e.sub, short: e.short, amount: e.amount, to: e.to }
  }).filter((e) => dayjs(e.date).isSame(m, 'month'))
  return [...monthly, ...oneOff].sort((a, b) => a.date.localeCompare(b.date))
}

// #endregion

