/**
 * ==========================================================================================
 *  PLATFORM SUBSCRIPTIONS: approve companies' plan changes and mark them paid (plan prices: platformPlans.tsx)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link PlatformSubscriptionsPage}: loads every company's plan ({@link usePlatformSubscriptions}) and splits
 *      them into {@link TABS} (Waiting for you, Active, Rejected, All)
 *   2. A company's "Upgrade plan" shows up as PENDING; Approve / Reject ({@link useSetSubscriptionStatus}) and
 *      Mark as paid / unpaid ({@link useSetSubscriptionPayment}) ask first in {@link ContractConfirmDialog}
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { ActionIcon, Alert, Badge, Menu, Skeleton, Text } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { CustomTabs } from '../../components/customTabs'
import { CustomTable, type CustomTableColumn } from '../../components/customTable/customTable'
import { ContractConfirmDialog } from '../company/loans/contractDialogs'
import { notifyError, notifyInfo, notifySuccess } from '../../utils/notify'
import { formatTzs } from '../../utils/format'
import { PLAN_LABEL } from '../../api/subscriptions'
import {
  usePlatformSubscriptions,
  useSetSubscriptionPayment,
  useSetSubscriptionStatus,
  type PlatformSubscription,
} from '../../api/platform'
import { formatDate } from './platformData'

// #region Labels

/** The white card look used on this page. */
const CARD = 'rounded-md bg-white shadow-card'

/** The plan's approval state. */
const STATUS: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Pending', color: 'yellow' },
  APPROVED: { label: 'Approved', color: 'green' },
  REJECTED: { label: 'Rejected', color: 'red' },
}

/** Whether the plan has been paid for. */
const PAYMENT: Record<string, { label: string; color: string }> = {
  PAID: { label: 'Paid', color: 'green' },
  UNPAID: { label: 'Unpaid', color: 'orange' },
}

/** A plan's name in words, also for a plan this page does not know yet. */
const planLabel = (p?: string | null) => PLAN_LABEL[p ?? ''] ?? p ?? '—'

/** An amount in TZS, "Free" at zero. */
const money = (n?: number | null) => (!n ? 'Free' : formatTzs(n))

/** A user limit, "Unlimited" when there is none. */
const users = (n?: number | null) => (n === null || n === undefined ? 'Unlimited' : String(n))

/** The subscription tabs: which plans each one shows. */
const TABS = [
  { value: 'pending', label: 'Waiting for you', test: (s: PlatformSubscription) => s.subscriptionStatus === 'PENDING', empty: 'No plan changes are waiting for you' },
  { value: 'active', label: 'Active', test: (s: PlatformSubscription) => s.subscriptionStatus === 'APPROVED', empty: 'No active plans' },
  { value: 'rejected', label: 'Rejected', test: (s: PlatformSubscription) => s.subscriptionStatus === 'REJECTED', empty: 'No rejected plans' },
  { value: 'all', label: 'All', test: () => true, empty: 'No subscriptions yet' },
] as const
/** One tab's key. */
type TabKey = (typeof TABS)[number]['value']

/** An action waiting for the admin to confirm it. */
type Pending =
  | { kind: 'status'; sub: PlatformSubscription; status: 'APPROVED' | 'REJECTED' }
  | { kind: 'payment'; sub: PlatformSubscription; paymentStatus: 'PAID' | 'UNPAID' }

// #endregion

// #region Small pieces

/** A value from a label map as a badge. */
function MapBadge({ map, value }: { map: Record<string, { label: string; color: string }>; value?: string | null }) {
  const s = map[value ?? ''] ?? { label: value ?? '—', color: 'gray' }
  return (
    <Badge variant="light" color={s.color} radius="sm" size="sm">
      {s.label}
    </Badge>
  )
}

/** The ⋮ menu button that opens a row's actions. */
function RowMenu({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <Menu position="bottom-end" shadow="md" width={200} withinPortal>
        <Menu.Target>
          <ActionIcon variant="subtle" color="gray" size="sm" aria-label={label}>
            <AppIcon name="ellipsis-vertical" />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>{children}</Menu.Dropdown>
      </Menu>
    </div>
  )
}

// #endregion

// #region Page

/** The Subscriptions page (platform admin). */
export function PlatformSubscriptionsPage() {
  const { data = [], isLoading, error } = usePlatformSubscriptions()
  const setStatus = useSetSubscriptionStatus()
  const setPayment = useSetSubscriptionPayment()
  const [tab, setTab] = useState<TabKey>('pending')
  const [pending, setPending] = useState<Pending | null>(null)

  const current = TABS.find((t) => t.value === tab) ?? TABS[0]
  const shown = data.filter(current.test)

  /** Runs the confirmed action, then a toast. */
  const confirm = async () => {
    if (!pending) return
    const p = pending
    setPending(null)
    try {
      if (p.kind === 'status') {
        await setStatus.mutateAsync({ id: p.sub.id, status: p.status })
        const who = p.sub.companyBusinessName ?? 'The company'
        if (p.status === 'APPROVED') notifySuccess(`${who} is now on the ${planLabel(p.sub.subscriptionName)} plan.`, 'Plan approved')
        else notifyInfo(`${who}'s request for the ${planLabel(p.sub.subscriptionName)} plan was rejected.`, 'Plan rejected')
      } else {
        await setPayment.mutateAsync({ id: p.sub.id, paymentStatus: p.paymentStatus })
        notifySuccess(`Marked as ${p.paymentStatus === 'PAID' ? 'paid' : 'unpaid'}.`, 'Payment updated')
      }
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'The change could not be saved.')
    }
  }

  /** The confirm dialog's words for the waiting action. */
  const dialog = (() => {
    if (!pending) return { title: '', message: '', label: '' }
    const who = pending.sub.companyBusinessName ?? 'this company'
    const plan = planLabel(pending.sub.subscriptionName)
    if (pending.kind === 'status') {
      return pending.status === 'APPROVED'
        ? { title: 'Approve plan', message: `Move ${who} to the ${plan} plan? Their user limit changes straight away.`, label: 'Approve' }
        : { title: 'Reject plan', message: `Reject ${who}'s request for the ${plan} plan? They stay on their current plan.`, label: 'Reject' }
    }
    return pending.paymentStatus === 'PAID'
      ? { title: 'Mark as paid', message: `Record that ${who} has paid for the ${plan} plan?`, label: 'Mark as paid' }
      : { title: 'Mark as unpaid', message: `Record that ${who} has not paid for the ${plan} plan?`, label: 'Mark as unpaid' }
  })()

  const columns: CustomTableColumn<PlatformSubscription>[] = [
    { accessor: 'companyBusinessName', header: 'Company', exportValue: (s) => s.companyBusinessName || '—' },
    { accessor: 'subscriptionName', header: 'Plan', exportValue: (s) => planLabel(s.subscriptionName) },
    {
      accessor: 'subscriptionStatus',
      header: 'Status',
      render: (s) => <MapBadge map={STATUS} value={s.subscriptionStatus} />,
      exportValue: (s) => STATUS[s.subscriptionStatus ?? '']?.label ?? s.subscriptionStatus ?? '—',
    },
    {
      accessor: 'paymentStatus',
      header: 'Payment',
      render: (s) => <MapBadge map={PAYMENT} value={s.paymentStatus} />,
      exportValue: (s) => PAYMENT[s.paymentStatus ?? '']?.label ?? s.paymentStatus ?? '—',
    },
    { accessor: 'companyUsersAccount', header: 'Users allowed', exportValue: (s) => users(s.companyUsersAccount) },
    { accessor: 'monthlyCost', header: 'Monthly price', exportValue: (s) => money(s.monthlyCost) },
    { accessor: 'createdAt', header: 'Requested', exportValue: (s) => formatDate(s.createdAt) },
    { accessor: 'updatedAt', header: 'Updated', exportValue: (s) => formatDate(s.updatedAt) },
    {
      accessor: 'id',
      header: 'Actions',
      sortable: false,
      align: 'right',
      render: (s) => (
        <RowMenu label="Subscription actions">
          {s.subscriptionStatus === 'PENDING' && (
            <>
              <Menu.Item leftSection={<AppIcon name="circle-check" />} onClick={() => setPending({ kind: 'status', sub: s, status: 'APPROVED' })}>
                Approve
              </Menu.Item>
              <Menu.Item color="red" leftSection={<AppIcon name="circle-x" />} onClick={() => setPending({ kind: 'status', sub: s, status: 'REJECTED' })}>
                Reject
              </Menu.Item>
              <Menu.Divider />
            </>
          )}
          {s.paymentStatus === 'PAID' ? (
            <Menu.Item leftSection={<AppIcon name="undo-2" />} onClick={() => setPending({ kind: 'payment', sub: s, paymentStatus: 'UNPAID' })}>
              Mark as unpaid
            </Menu.Item>
          ) : (
            <Menu.Item leftSection={<AppIcon name="banknote" />} onClick={() => setPending({ kind: 'payment', sub: s, paymentStatus: 'PAID' })}>
              Mark as paid
            </Menu.Item>
          )}
        </RowMenu>
      ),
      exportValue: () => '',
    },
  ]

  return (
    <DashboardLayout
      title="Subscriptions"
      subtitle="Approve companies' plan changes and record their payments"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Platform' }, { label: 'Subscriptions' }]}
    >
      <div className="space-y-4">
        {error && (
          <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">{error instanceof Error ? error.message : 'The subscriptions could not be loaded.'}</Text>
          </Alert>
        )}

        <div className={`${CARD} p-4`}>
          <div className="mb-3">
            <CustomTabs
              ariaLabel="Subscription filters"
              className="w-fit p-0"
              value={tab}
              onChange={(value) => setTab(value as TabKey)}
              tabs={TABS.map((t) => ({ value: t.value, label: `${t.label} (${data.filter(t.test).length})` }))}
            />
          </div>

          {isLoading ? (
            <Skeleton h={240} radius="md" />
          ) : (
            <CustomTable<PlatformSubscription>
              size="md"
              data={shown}
              columns={columns}
              searchInput
              searchPlaceholder="Search company"
              searchKeys={['companyBusinessName']}
              filters={{
                companyBusinessName: 'select',
                subscriptionName: Object.entries(PLAN_LABEL).map(([value, label]) => ({ value, label })),
                paymentStatus: Object.entries(PAYMENT).map(([value, p]) => ({ value, label: p.label })),
              }}
              filterLabels={{ companyBusinessName: 'Company', subscriptionName: 'Plan', paymentStatus: 'Payment' }}
              defaultSort={{ accessor: 'updatedAt', direction: 'desc' }}
              noRecordText={current.empty}
              exportCsv
              exportFileName="subscriptions"
              print
              printTitle="Subscriptions"
            />
          )}
        </div>
      </div>

      <ContractConfirmDialog
        opened={!!pending}
        title={dialog.title}
        message={dialog.message}
        confirmLabel={dialog.label}
        onClose={() => setPending(null)}
        onConfirm={() => void confirm()}
      />
    </DashboardLayout>
  )
}

// #endregion
