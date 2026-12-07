/**
 * ==========================================================================================
 *  PLAN CARD: the company's subscription plan on the Company Profile page, with "Change plan"
 * ==========================================================================================
 *
 * How it works, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link PlanCard}: the current plan ({@link useCurrentSubscription}): name, state, user limit and price
 *   2. "Change plan" opens {@link PlanPicker}: every plan on offer ({@link usePlans}) side by side
 *   3. Choosing one sends the request ({@link useChangePlan}); a toast confirms it ({@link notifySuccess});
 *      it waits for a platform admin's approval, and the card shows "Pending approval" until then
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useState } from 'react'
import { Badge, Button, Modal, SegmentedControl, Skeleton, Text } from '@mantine/core'
import { AppIcon } from '../../../../components/appIcon'
import { formatTzs } from '../../../../utils/format'
import { notifySuccess } from '../../../../utils/notify'
import { usePageAccess } from '../../../auth/usePageAccess'
import {
  PLAN_LABEL,
  planStatusOf,
  useChangePlan,
  useCurrentSubscription,
  usePlans,
  type Plan,
} from '../../../../api/subscriptions'

// #region Helpers

/** How the price is shown: per month, per quarter or per year. */
type Period = 'monthly' | 'quarterly' | 'annual'

/** The words after a price. */
const PER: Record<Period, string> = { monthly: '/ month', quarterly: '/ quarter', annual: '/ year' }

/** A plan's price for a period ("Free" at zero). */
function price(p: { monthlyCost?: number | null; quarterlyCost?: number | null; annualCost?: number | null }, period: Period) {
  const n = period === 'monthly' ? p.monthlyCost : period === 'quarterly' ? p.quarterlyCost : p.annualCost
  return !n ? 'Free' : formatTzs(n)
}

/** "DEFAULT" -> "Default" (unknown names are tidied the same way). */
const planName = (name: string) => PLAN_LABEL[name] ?? name.charAt(0) + name.slice(1).toLowerCase()

/** "2 users" / "1 user" / "Unlimited users" */
const usersText = (n?: number | null) => (n == null ? 'Unlimited users' : `${n} user${n === 1 ? '' : 's'}`)

// #endregion

// #region Card

/** The current plan, and the button to change it (roles with Subscription -> Edit). */
export function PlanCard() {
  const { canView, canEdit } = usePageAccess('administration', 'subscription')
  const { data: sub, isLoading } = useCurrentSubscription(canView)
  const [picking, setPicking] = useState(false)

  if (!canView) return null

  const status = sub ? planStatusOf(sub) : null
  const pending = sub?.subscriptionStatus === 'PENDING'

  return (
    <div className="rounded-md bg-white p-5 shadow-card">
      <Text size="sm" fw={600} mb={6}>
        Plan
      </Text>
      {isLoading ? (
        <Skeleton h={90} radius="md" />
      ) : !sub ? (
        <Text size="xs" c="dimmed">
          The plan could not be loaded.
        </Text>
      ) : (
        <>
          <div className="rounded-md border border-gray-200 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AppIcon name="credit-card" size={16} className="text-gray-400" />
                <span className="text-base font-semibold text-gray-800">{planName(sub.subscriptionName)} plan</span>
              </div>
              {status && (
                <Badge size="sm" variant="light" color={status.color}>
                  {status.label}
                </Badge>
              )}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
              <div>
                <div className="text-gray-500">Users allowed</div>
                <div className="font-medium text-gray-800">{usersText(sub.companyUsersAccount)}</div>
              </div>
              <div>
                <div className="text-gray-500">Price</div>
                <div className="font-medium text-gray-800">
                  {price(sub, 'monthly')} {sub.monthlyCost ? PER.monthly : ''}
                </div>
              </div>
            </div>
          </div>
          {pending && (
            <Text size="xs" c="dimmed" mt="xs">
              Your plan change is waiting for approval by the platform team.
            </Text>
          )}
          {canEdit && (
            <Button
              fullWidth
              size="xs"
              mt="sm"
              variant="light"
              leftSection={<AppIcon name="trending-up" size={14} />}
              disabled={pending}
              onClick={() => setPicking(true)}
            >
              {pending ? 'Change requested' : 'Upgrade plan'}
            </Button>
          )}
          <PlanPicker
            opened={picking}
            current={sub.subscriptionName}
            onClose={() => setPicking(false)}
            onRequested={(plan) =>
              notifySuccess(
                `Your request to move to the ${planName(plan)} plan was sent. It takes effect once the platform team approves it.`,
                'Plan change requested',
              )
            }
          />
        </>
      )}
    </div>
  )
}

// #endregion

// #region Plan picker

/** Every plan side by side; choosing one sends the change request. */
function PlanPicker({
  opened,
  current,
  onClose,
  onRequested,
}: {
  opened: boolean
  current: string
  onClose: () => void
  onRequested: (plan: string) => void
}) {
  const { data: plans, isLoading, error } = usePlans(opened)
  const change = useChangePlan()
  const [period, setPeriod] = useState<Period>('monthly')
  const [choosing, setChoosing] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  /** Sends the request for one plan. */
  const request = (plan: Plan) => {
    setChoosing(plan.planName)
    setFailure(null)
    change.mutate(plan.planName, {
      onSuccess: () => {
        onRequested(plan.planName)
        onClose()
      },
      onError: (err) => setFailure(err instanceof Error ? err.message : 'The request could not be sent.'),
      onSettled: () => setChoosing(null),
    })
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Change plan" centered size="xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Text size="sm" c="dimmed">
          Pick a plan. The change takes effect once the platform team approves it.
        </Text>
        <SegmentedControl
          size="xs"
          value={period}
          onChange={(v) => setPeriod(v as Period)}
          data={[
            { value: 'monthly', label: 'Monthly' },
            { value: 'quarterly', label: 'Quarterly' },
            { value: 'annual', label: 'Annual' },
          ]}
        />
      </div>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Skeleton h={180} />
          <Skeleton h={180} />
          <Skeleton h={180} />
        </div>
      ) : error || !plans ? (
        <Text size="sm" c="red">
          {error instanceof Error ? error.message : 'The plans could not be loaded.'}
        </Text>
      ) : (
        <div className={`grid gap-3 ${plans.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          {plans.map((p) => {
            const isCurrent = p.planName === current
            return (
              <div
                key={p.planName}
                className={`flex flex-col rounded-md border p-4 ${isCurrent ? 'border-brand bg-brand-subtle/40' : 'border-gray-200'}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-gray-800">{planName(p.planName)}</span>
                  {isCurrent && (
                    <Badge size="xs" variant="light">
                      Current
                    </Badge>
                  )}
                </div>
                <div className="mt-2 text-lg font-bold text-gray-800">{price(p, period)}</div>
                <div className="text-xs text-gray-500">{price(p, period) === 'Free' ? 'no charge' : PER[period]}</div>
                <ul className="mt-3 flex-1 space-y-1.5 text-xs text-gray-600">
                  <li className="flex items-center gap-1.5">
                    <AppIcon name="users" size={13} className="text-gray-400" />
                    {usersText(p.companyUsersAccount)} (company)
                  </li>
                  <li className="flex items-center gap-1.5">
                    <AppIcon name="user-round" size={13} className="text-gray-400" />
                    {usersText(p.individualUsersAccount)} (individual)
                  </li>
                </ul>
                <Button
                  mt="md"
                  size="xs"
                  fullWidth
                  variant={isCurrent ? 'default' : 'filled'}
                  disabled={isCurrent || (choosing !== null && choosing !== p.planName)}
                  loading={choosing === p.planName}
                  onClick={() => request(p)}
                >
                  {isCurrent ? 'Your plan' : `Choose ${planName(p.planName)}`}
                </Button>
              </div>
            )
          })}
        </div>
      )}

      {failure && (
        <Text size="xs" c="red" mt="sm">
          {failure}
        </Text>
      )}
    </Modal>
  )
}

// #endregion
