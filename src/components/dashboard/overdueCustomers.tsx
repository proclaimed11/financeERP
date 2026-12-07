/**
 * ==========================================================================================
 *  OVERDUE CUSTOMERS: the dashboard card listing who owes the company money past the due date
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link SAMPLE_OVERDUE_INVOICES}: the late invoices (sample data until the receivables API exists)
 *   2. {@link lateness}: how many days late each one is, and its colour (1-30, 31-60, 61-90, 90+ days)
 *   3. {@link OverdueCustomers}: the total overdue on top, then the customers, latest first; "View all" opens invoices
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { Link } from 'react-router-dom'
import { Button, Text } from '@mantine/core'
import { AppIcon } from '../appIcon'
import { formatTzs } from '../../utils/format'
import { SAMPLE_OVERDUE_INVOICES, daysSince } from '../../pages/company/financeSample'

// #region Lateness

/** How many customers the card lists. */
const SHOWN = 5

/** The lateness bands, from mildest to worst: the most days late in each band, and its badge colour. */
const BANDS = [
  { upTo: 30, label: '1-30 days', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  { upTo: 60, label: '31-60 days', badge: 'bg-orange-50 text-orange-700 border-orange-200' },
  { upTo: 90, label: '61-90 days', badge: 'bg-red-50 text-red-700 border-red-200' },
  { upTo: Infinity, label: '90+ days', badge: 'bg-red-100 text-red-800 border-red-300' },
]

/** Days late for a due date, and the band it falls in. */
function lateness(dueDate: string) {
  const days = Math.max(1, daysSince(dueDate))
  return { days, band: BANDS.find((b) => days <= b.upTo) ?? BANDS[BANDS.length - 1] }
}

/** "Kilimanjaro Traders Ltd" -> "KT" */
const initials = (name: string) =>
  name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

// #endregion

// #region Card

/** The Overdue Customers card. */
export function OverdueCustomers() {
  const rows = [...SAMPLE_OVERDUE_INVOICES]
    .map((inv) => ({ ...inv, ...lateness(inv.dueDate) }))
    .sort((a, b) => b.days - a.days)
  const total = rows.reduce((sum, r) => sum + r.amount, 0)

  return (
    <section className="flex h-full flex-col rounded-md bg-white p-4 shadow-card">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Text fw={600} size="sm" className="text-slate-800">
            Overdue Customers
          </Text>
          <Text size="xs" c="dimmed">
            Who owes you money past the due date
          </Text>
        </div>
        <Button
          component={Link}
          to="/invoices"
          size="compact-xs"
          variant="subtle"
          rightSection={<AppIcon name="chevron-right" size={13} />}
        >
          View all
        </Button>
      </div>

      {rows.length === 0 ? (
        <Text size="xs" c="dimmed" className="py-6 text-center">
          No customer is late. Nice!
        </Text>
      ) : (
        <>
          {/* the total overdue, in red, with how many invoices make it up */}
          <div className="mb-1 flex items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
              Total overdue · {rows.length} invoice{rows.length === 1 ? '' : 's'}
            </span>
            <span className="flex items-baseline gap-1 font-semibold tabular-nums text-red-600">
              <span className="text-[10px] tracking-wide text-slate-400">TZS</span>
              {total.toLocaleString('en-US')}
            </span>
          </div>

          {/* one line per late invoice, the latest first: who, which invoice, how late, how much */}
          <div className="divide-y divide-slate-100">
            {rows.slice(0, SHOWN).map((r) => (
              <Link
                key={r.id}
                to="/invoices"
                className="flex items-center gap-3 rounded-md px-1.5 py-2 no-underline transition-colors hover:bg-slate-50"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600">
                  {initials(r.customer)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-slate-800">{r.customer}</span>
                  <span className="block truncate text-[11px] text-slate-500">
                    {r.number} · {r.days} day{r.days === 1 ? '' : 's'} late
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className="text-xs font-semibold tabular-nums text-slate-700">{formatTzs(r.amount)}</span>
                  <span className={`rounded border px-1.5 text-[10px] font-medium leading-4 ${r.band.badge}`}>
                    {r.band.label}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

// #endregion
