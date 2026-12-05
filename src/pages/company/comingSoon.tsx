/**
 * ==========================================================================================
 *  COMING SOON: one shared page for finance links whose module is still being built
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link ComingSoonPage}: reads the address, finds its sidebar link and section
 *   2. {@link COMING_SOON_NOTES}: a one-line description of what that module will do
 *   3. The page shows the module name, the description and a way back to the dashboard
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { Button, Text } from '@mantine/core'
import { useLocation, useNavigate } from 'react-router-dom'
import { AppIcon } from '../../components/appIcon'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { navSections } from '../../components/layout/navItems'

// #region Notes

/** What each upcoming module will do, keyed by its sidebar link key. */
const COMING_SOON_NOTES: Record<string, string> = {
  'journal-entries': 'Record manual journals with debit and credit lines, send them for approval and post them to the ledger.',
  'trial-balance': 'See every account’s debit and credit balance for a period, and check that the books balance.',
  customers: 'Keep your customers, their contacts, payment terms and what each one owes you.',
  invoices: 'Create and send invoices, follow what is unpaid and see which ones are overdue.',
  receipts: 'Record money received from customers and match it to their invoices.',
  suppliers: 'Keep your suppliers, their bank details and what you owe each one.',
  bills: 'Capture supplier bills, send them for approval and track their due dates.',
  'supplier-payments': 'Pay approved bills and keep a record of every payment made.',
  'bank-accounts': 'Add your bank and mobile money accounts and follow their balances.',
  reconciliation: 'Match bank statement lines to the entries in your books.',
  subscription: 'See your plan, what it includes and upgrade when you need more.',
}

// #endregion

// #region Page

/** The "being built" page, titled after the sidebar link that opened it. */
export function ComingSoonPage() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const section = navSections.find((s) => s.items.some((i) => i.path === pathname))
  const item = section?.items.find((i) => i.path === pathname)
  const title = item?.label ?? 'Coming soon'

  return (
    <DashboardLayout
      title={title}
      subtitle={section ? section.label : undefined}
      breadcrumbs={[{ label: 'Home', to: '/' }, ...(section ? [{ label: section.label }] : []), { label: title }]}
    >
      <section className="flex flex-col items-center rounded-md bg-white px-6 py-14 text-center shadow-[0_10px_30px_rgba(76,87,125,0.12)]">
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-brand-subtle text-brand-dark">
          <AppIcon name={item?.icon ?? 'hourglass'} size={26} strokeWidth={1.6} />
        </span>
        <Text size="11px" fw={600} tt="uppercase" c="dimmed" className="tracking-[0.08em]">
          Module in progress
        </Text>
        <Text fw={600} size="lg" className="mt-1 text-slate-800">
          {title} is coming soon
        </Text>
        <Text size="sm" c="dimmed" className="mt-2 max-w-md">
          {(item && COMING_SOON_NOTES[item.key]) ?? 'This part of the finance system is being built.'}
        </Text>
        <Button mt="lg" variant="light" leftSection={<AppIcon name="arrow-left" size={16} />} onClick={() => navigate('/')}>
          Back to dashboard
        </Button>
      </section>
    </DashboardLayout>
  )
}

// #endregion
