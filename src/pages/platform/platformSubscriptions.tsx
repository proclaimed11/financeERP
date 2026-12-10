/**
 * ==========================================================================================
 *  PLATFORM SUBSCRIPTIONS: approve companies' plan changes, mark them paid, and set each plan's prices
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link PlatformSubscriptionsPage}: loads every company's plan ({@link usePlatformSubscriptions}) and splits
 *      them into {@link TABS} (Waiting for you, Active, Rejected, All), plus the Plan prices tab
 *   2. A company's "Upgrade plan" shows up as PENDING; Approve / Reject ({@link useSetSubscriptionStatus}) and
 *      Mark as paid / unpaid ({@link useSetSubscriptionPayment}) ask first in {@link ContractConfirmDialog}
 *   3. {@link PlanPrices}: each plan's monthly / quarterly / annual price and user limit
 *      ({@link useSubscriptionCosts}); {@link PriceDialog} adds or edits one, Delete removes it
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { ActionIcon, Alert, Badge, Button, Group, Menu, Modal, NumberInput, Select, Skeleton, Text } from '@mantine/core'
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
  useSubscriptionCostMutations,
  useSubscriptionCosts,
  type PlatformSubscription,
  type SubscriptionCost,
  type SubscriptionCostBody,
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
/** One tab's key, including the Plan prices tab. */
type TabKey = (typeof TABS)[number]['value'] | 'prices'

/** An action waiting for the admin to confirm it. */
type Pending =
  | { kind: 'status'; sub: PlatformSubscription; status: 'APPROVED' | 'REJECTED' }
  | { kind: 'payment'; sub: PlatformSubscription; paymentStatus: 'PAID' | 'UNPAID' }
  | { kind: 'delete-price'; cost: SubscriptionCost }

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

// #region Price dialog

/** What the price dialog is doing: adding a plan's prices, or editing one plan's. */
type PriceEdit = { mode: 'add'; plans: string[] } | { mode: 'edit'; cost: SubscriptionCost }

/** Adds or edits one plan's prices and user limit (empty limit = unlimited). */
function PriceDialog({ edit, onClose }: { edit: PriceEdit | null; onClose: () => void }) {
  const { create, update } = useSubscriptionCostMutations()
  const start = edit?.mode === 'edit' ? edit.cost : null
  const [plan, setPlan] = useState<string | null>(null)
  const [monthly, setMonthly] = useState<number | string>(start?.monthlyCost ?? 0)
  const [quarterly, setQuarterly] = useState<number | string>(start?.quarterlyCost ?? 0)
  const [annual, setAnnual] = useState<number | string>(start?.annualCost ?? 0)
  const [limit, setLimit] = useState<number | string>(start?.maxCompanyUsers ?? '')
  const saving = create.isPending || update.isPending
  const error = create.error ?? update.error
  const ready = edit?.mode === 'edit' || !!plan

  /** Sends the prices, then a toast. */
  const save = async () => {
    if (!edit || !ready) return
    const body: SubscriptionCostBody = {
      monthlyCost: Number(monthly) || 0,
      quarterlyCost: Number(quarterly) || 0,
      annualCost: Number(annual) || 0,
      maxCompanyUsers: limit === '' ? null : Number(limit),
    }
    try {
      if (edit.mode === 'edit') await update.mutateAsync({ id: edit.cost.id, body })
      else await create.mutateAsync({ ...body, planName: plan ?? '' })
      notifySuccess(`The ${planLabel(edit.mode === 'edit' ? edit.cost.planName : plan)} plan's prices were saved.`, 'Prices saved')
      onClose()
    } catch {
      // the error is shown in the dialog
    }
  }

  return (
    <Modal
      opened={!!edit}
      onClose={onClose}
      title={edit?.mode === 'edit' ? `Edit ${planLabel(edit.cost.planName)} prices` : 'Add plan prices'}
      centered
    >
      <div className="space-y-3">
        {edit?.mode === 'add' && (
          <Select
            label="Plan"
            placeholder="Choose a plan"
            data={edit.plans.map((p) => ({ value: p, label: planLabel(p) }))}
            value={plan}
            onChange={setPlan}
            withAsterisk
          />
        )}
        <NumberInput label="Monthly price (TZS)" min={0} thousandSeparator="," value={monthly} onChange={setMonthly} />
        <NumberInput label="Quarterly price (TZS)" min={0} thousandSeparator="," value={quarterly} onChange={setQuarterly} />
        <NumberInput label="Annual price (TZS)" min={0} thousandSeparator="," value={annual} onChange={setAnnual} />
        <NumberInput
          label="Users allowed"
          description="Leave empty for unlimited"
          min={1}
          allowDecimal={false}
          value={limit}
          onChange={setLimit}
        />
        {error && (
          <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
            <Text size="sm">{error instanceof Error ? error.message : 'The prices could not be saved.'}</Text>
          </Alert>
        )}
        <Group justify="flex-end" mt="md">
          <Button size="xs" variant="default" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button size="xs" loading={saving} disabled={!ready} onClick={() => void save()}>
            Save
          </Button>
        </Group>
      </div>
    </Modal>
  )
}

// #endregion

// #region Plan prices

/** The Plan prices tab: one row per plan, with Add / Edit / Delete. */
function PlanPrices({ onDelete }: { onDelete: (cost: SubscriptionCost) => void }) {
  const { data = [], isLoading, error } = useSubscriptionCosts()
  const [edit, setEdit] = useState<PriceEdit | null>(null)
  const missing = Object.keys(PLAN_LABEL).filter((p) => !data.some((c) => c.planName === p))

  const columns: CustomTableColumn<SubscriptionCost>[] = [
    { accessor: 'planName', header: 'Plan', exportValue: (c) => planLabel(c.planName) },
    { accessor: 'monthlyCost', header: 'Monthly', exportValue: (c) => money(c.monthlyCost) },
    { accessor: 'quarterlyCost', header: 'Quarterly', exportValue: (c) => money(c.quarterlyCost) },
    { accessor: 'annualCost', header: 'Annual', exportValue: (c) => money(c.annualCost) },
    { accessor: 'maxCompanyUsers', header: 'Users allowed', exportValue: (c) => users(c.maxCompanyUsers) },
    {
      accessor: 'id',
      header: 'Actions',
      sortable: false,
      align: 'right',
      render: (c) => (
        <RowMenu label="Plan price actions">
          <Menu.Item leftSection={<AppIcon name="pencil" />} onClick={() => setEdit({ mode: 'edit', cost: c })}>
            Edit prices
          </Menu.Item>
          {c.planName !== 'DEFAULT' && (
            <Menu.Item color="red" leftSection={<AppIcon name="trash" />} onClick={() => onDelete(c)}>
              Delete
            </Menu.Item>
          )}
        </RowMenu>
      ),
      exportValue: () => '',
    },
  ]

  return (
    <div className="space-y-3">
      {error && (
        <Alert color="red" variant="light" icon={<AppIcon name="triangle-alert" />}>
          <Text size="sm">{error instanceof Error ? error.message : 'The plan prices could not be loaded.'}</Text>
        </Alert>
      )}
      {missing.length > 0 && (
        <Group justify="flex-end">
          <Button size="xs" leftSection={<AppIcon name="plus" />} onClick={() => setEdit({ mode: 'add', plans: missing })}>
            Add plan prices
          </Button>
        </Group>
      )}
      {isLoading ? (
        <Skeleton h={180} radius="md" />
      ) : (
        <CustomTable<SubscriptionCost> size="md" data={data} columns={columns} noRecordText="No plan prices yet" />
      )}
      {/* key: a fresh form each time the dialog opens */}
      <PriceDialog key={edit ? (edit.mode === 'edit' ? edit.cost.id : 'add') : 'closed'} edit={edit} onClose={() => setEdit(null)} />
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
  const { remove } = useSubscriptionCostMutations()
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
      } else if (p.kind === 'payment') {
        await setPayment.mutateAsync({ id: p.sub.id, paymentStatus: p.paymentStatus })
        notifySuccess(`Marked as ${p.paymentStatus === 'PAID' ? 'paid' : 'unpaid'}.`, 'Payment updated')
      } else {
        await remove.mutateAsync(p.cost.id)
        notifyInfo(`The ${planLabel(p.cost.planName)} plan's prices were deleted.`, 'Prices deleted')
      }
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'The change could not be saved.')
    }
  }

  /** The confirm dialog's words for the waiting action. */
  const dialog = (() => {
    if (!pending) return { title: '', message: '', label: '' }
    if (pending.kind === 'delete-price') {
      const plan = planLabel(pending.cost.planName)
      return {
        title: 'Delete plan prices',
        message: `Delete the ${plan} plan's prices? Companies can no longer choose this plan. This fails while a company is on it.`,
        label: 'Delete',
      }
    }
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
      subtitle="Approve plan changes, record payments and set plan prices"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Platform' }, { label: 'Subscriptions' }]}
    >
      <div className="space-y-4">
        {error && tab !== 'prices' && (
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
              tabs={[
                ...TABS.map((t) => ({ value: t.value, label: `${t.label} (${data.filter(t.test).length})` })),
                { value: 'prices', label: 'Plan prices' },
              ]}
            />
          </div>

          {tab === 'prices' ? (
            <PlanPrices onDelete={(cost) => setPending({ kind: 'delete-price', cost })} />
          ) : isLoading ? (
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
