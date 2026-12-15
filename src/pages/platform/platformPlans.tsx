/**
 * ==========================================================================================
 *  PLATFORM PLANS: each subscription plan's prices, user limit and branch limit (kept apart from the plan-change approvals)
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link PlatformPlansPage}: the page; {@link PlanPrices} lists each plan's monthly / quarterly / annual price
 *      and its user and branch limits ({@link useSubscriptionCosts}); new limits apply to every company on the plan
 *   2. "Add plan prices" ({@link PriceDialog}) adds prices for a plan that has none. It is always shown, but off
 *      when every plan (Default, Basic, Pro) already has prices; the backend knows only these 3 plans
 *   3. Edit opens the same dialog; Delete asks first in {@link ContractConfirmDialog}; a plan a company is on
 *      cannot be deleted ({@link useSubscriptionCostMutations})
 *   4. The Default plan ({@link isDefault}) is locked: no Edit or Delete, it is the free plan every company starts on
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { ActionIcon, Alert, Button, Group, Menu, Modal, NumberInput, Select, Skeleton, Text, Tooltip } from '@mantine/core'
import { AppIcon } from '../../components/appIcon'
import { DashboardLayout } from '../../components/layout/dashboardLayout'
import { CustomTable, type CustomTableColumn } from '../../components/customTable/customTable'
import { ContractConfirmDialog } from '../company/loans/contractDialogs'
import { notifyError, notifyInfo, notifySuccess } from '../../utils/notify'
import { formatTzs } from '../../utils/format'
import { PLAN_LABEL } from '../../api/subscriptions'
import {
  useSubscriptionCostMutations,
  useSubscriptionCosts,
  type SubscriptionCost,
  type SubscriptionCostBody,
} from '../../api/platform'

// #region Labels

/** The white card look used on this page. */
const CARD = 'rounded-md bg-white shadow-card'

/** A plan's name in words, also for a plan this page does not know yet. */
const planLabel = (p?: string | null) => PLAN_LABEL[p ?? ''] ?? p ?? '—'

/** An amount in TZS, "Free" at zero. */
const money = (n?: number | null) => (!n ? 'Free' : formatTzs(n))

/** True for the Default plan: every new company starts on it, so it cannot be edited or deleted. */
const isDefault = (c: SubscriptionCost) => c.planName === 'DEFAULT'

/** A user or branch limit, "Unlimited" when there is none. */
const users = (n?: number | null) => (n === null || n === undefined ? 'Unlimited' : String(n))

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

/** Adds or edits one plan's prices and limits (empty limit = unlimited). */
function PriceDialog({ edit, onClose }: { edit: PriceEdit | null; onClose: () => void }) {
  const { create, update } = useSubscriptionCostMutations()
  const start = edit?.mode === 'edit' ? edit.cost : null
  const [plan, setPlan] = useState<string | null>(null)
  const [monthly, setMonthly] = useState<number | string>(start?.monthlyCost ?? 0)
  const [quarterly, setQuarterly] = useState<number | string>(start?.quarterlyCost ?? 0)
  const [annual, setAnnual] = useState<number | string>(start?.annualCost ?? 0)
  const [limit, setLimit] = useState<number | string>(start?.maxCompanyUsers ?? '')
  const [branches, setBranches] = useState<number | string>(start?.maxBranches ?? '')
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
      maxBranches: branches === '' ? null : Number(branches),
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
        <NumberInput
          label="Branches allowed"
          description="Leave empty for unlimited"
          min={0}
          allowDecimal={false}
          value={branches}
          onChange={setBranches}
        />
        {edit?.mode === 'edit' && (
          <Text size="xs" c="dimmed">
            New limits apply at once to every company already on this plan.
          </Text>
        )}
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

/** The plans table: one row per plan, with Add / Edit / Delete. */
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
    { accessor: 'maxBranches', header: 'Branches allowed', exportValue: (c) => users(c.maxBranches) },
    {
      accessor: 'id',
      header: 'Actions',
      sortable: false,
      align: 'right',
      render: (c) =>
        isDefault(c) ? (
          <Tooltip label="The Default plan is the free plan every company starts on. It cannot be changed." withArrow>
            <span className="inline-flex items-center gap-1 text-xs text-gray-400">
              <AppIcon name="lock-keyhole" size={13} />
              Locked
            </span>
          </Tooltip>
        ) : (
          <RowMenu label="Plan price actions">
            <Menu.Item leftSection={<AppIcon name="pencil" />} onClick={() => setEdit({ mode: 'edit', cost: c })}>
              Edit
            </Menu.Item>
            <Menu.Item color="red" leftSection={<AppIcon name="trash" />} onClick={() => onDelete(c)}>
              Delete
            </Menu.Item>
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
      {/* the backend only knows these 3 plans, each with one price row: off once all 3 have one */}
      <Group justify="flex-end">
        <Tooltip label="Every plan already has prices. Edit one from its row instead." disabled={missing.length > 0 || isLoading} withArrow>
          <span>
            <Button
              size="xs"
              leftSection={<AppIcon name="plus" />}
              disabled={missing.length === 0 || isLoading}
              onClick={() => setEdit({ mode: 'add', plans: missing })}
            >
              Add plan prices
            </Button>
          </span>
        </Tooltip>
      </Group>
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

/** The Plans page (platform admin). */
export function PlatformPlansPage() {
  const { remove } = useSubscriptionCostMutations()
  const [toDelete, setToDelete] = useState<SubscriptionCost | null>(null)

  /** Deletes the plan's prices, then a toast. */
  const confirmDelete = async () => {
    if (!toDelete) return
    const cost = toDelete
    setToDelete(null)
    try {
      await remove.mutateAsync(cost.id)
      notifyInfo(`The ${planLabel(cost.planName)} plan's prices were deleted.`, 'Prices deleted')
    } catch (e) {
      notifyError(e instanceof Error ? e.message : 'The prices could not be deleted.')
    }
  }

  return (
    <DashboardLayout
      title="Plans"
      subtitle="Each subscription plan's prices and how many users it allows"
      breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Platform' }, { label: 'Plans' }]}
    >
      <div className={`${CARD} p-4`}>
        <PlanPrices onDelete={setToDelete} />
      </div>

      <ContractConfirmDialog
        opened={!!toDelete}
        title="Delete plan prices"
        message={`Delete the ${planLabel(toDelete?.planName)} plan's prices? Companies can no longer choose this plan. This fails while a company is on it.`}
        confirmLabel="Delete"
        onClose={() => setToDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </DashboardLayout>
  )
}

// #endregion
