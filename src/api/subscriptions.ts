/**
 * ==========================================================================================
 *  SUBSCRIPTIONS API: the signed-in company's plan (real backend)
 * ==========================================================================================
 *
 * How it is used, start to end (Ctrl+Click a name to jump to its code):
 * ------------------------------------------------------------------------
 *   1. {@link subscriptionSchema}: checks the plan the server sends back
 *   2. {@link useCurrentSubscription}: reads the company's current plan (shown in the top bar)
 *   3. {@link PLAN_LABEL} / {@link planStatusOf}: plan name and its state, in plain words
 */

// ==========================================================================================
//  CODE STARTS HERE
// ==========================================================================================

import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { api } from './client'

// #region Shape

/** One subscription (SubscriptionResponse). */
export const subscriptionSchema = z.object({
  id: z.string(),
  /** DEFAULT | BASIC | PRO */
  subscriptionName: z.string(),
  /** PENDING | APPROVED | REJECTED */
  subscriptionStatus: z.string().nullish(),
  /** UNPAID | PAID */
  paymentStatus: z.string().nullish(),
  /** most active users a COMPANY account may have */
  companyUsersAccount: z.number().nullish(),
  individualUsersAccount: z.number().nullish(),
  monthlyCost: z.number().nullish(),
  quarterlyCost: z.number().nullish(),
  annualCost: z.number().nullish(),
  createdAt: z.string().nullish(),
  updatedAt: z.string().nullish(),
})
export type Subscription = z.infer<typeof subscriptionSchema>

// #endregion

// #region Reading

/** The company's current plan (needs SUBSCRIPTION:READ; nothing is shown when not allowed). */
export const useCurrentSubscription = (enabled = true) =>
  useQuery({
    queryKey: ['subscriptions', 'current'],
    queryFn: () => api<Subscription>('/api/v1/subscriptions/current', { schema: subscriptionSchema }),
    enabled,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })

// #endregion

// #region Words

/** Plan names as shown to people. */
export const PLAN_LABEL: Record<string, string> = { DEFAULT: 'Default', BASIC: 'Basic', PRO: 'Pro' }

/** The plan's state in one word with a colour: waiting for approval, unpaid, rejected, or active. */
export function planStatusOf(s: Subscription): { label: string; color: 'green' | 'yellow' | 'red' } {
  if (s.subscriptionStatus === 'REJECTED') return { label: 'Rejected', color: 'red' }
  if (s.subscriptionStatus === 'PENDING') return { label: 'Pending approval', color: 'yellow' }
  if (s.paymentStatus === 'UNPAID') return { label: 'Unpaid', color: 'yellow' }
  return { label: 'Active', color: 'green' }
}

// #endregion
